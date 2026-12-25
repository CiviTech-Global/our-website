import { nowTokens, smsMemberSafely } from './sms/dispatch.js';
import { timingSafeEqual } from 'node:crypto';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { audit } from './marketplace-ops.service.js';
import { notifySafely } from './notifications.service.js';
import { revokeAllUserRefreshTokens } from './auth.service.js';
import { sha256Hex } from '../utils/hash.js';
import {
  generateRecoveryCodes,
  generateSecret,
  otpauthUri,
  verifyTotp,
} from '../utils/totp.js';

/**
 * Two-factor authentication.
 *
 * Opt-in per account, because forcing it on a public registration flow would
 * cost more people than it protects. Staff can turn it on for one account
 * (`mfaRequired`), and take it off for somebody who lost their phone. It matters for staff: an admin session
 * can read every CV that arrives and every client attachment, much of it under
 * NDA, so a stolen password should not be the whole story.
 *
 * Enrolment is two steps on purpose. Handing out a secret and switching MFA on
 * in the same call locks out anyone whose authenticator did not actually take
 * it — which is the single most common way self-service MFA goes wrong.
 */

const ISSUER = 'CiviTech Global';

export interface EnrolmentStart {
  secret: string;
  otpauthUri: string;
}

/**
 * Step one: generate a secret and hand it over, without enabling anything.
 *
 * Stored immediately so step two can verify against it, but `mfaEnabledAt`
 * stays null, which is what every other code path reads.
 */
export async function beginEnrolment(userId: string): Promise<EnrolmentStart> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { email: true, mfaEnabledAt: true },
  });

  if (!user) throw new AppError('حساب کاربری پیدا نشد.', 404);
  if (user.mfaEnabledAt) {
    throw new AppError('ورود دومرحله‌ای پیش‌تر فعال شده است.', 409);
  }

  const secret = generateSecret();

  // Overwrites any half-finished attempt. Someone who started, lost the
  // screen and started again should get a working secret, not the old one.
  await prisma.user.update({ where: { id: userId }, data: { mfaSecret: secret } });

  return { secret, otpauthUri: otpauthUri(secret, user.email, ISSUER) };
}

/**
 * Step two: prove the authenticator holds the secret, then switch it on.
 *
 * Returns the recovery codes, once. They are stored hashed, so this is the
 * only moment they can be shown — which the caller has to make clear.
 */
export async function confirmEnrolment(userId: string, code: string): Promise<string[]> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { mfaSecret: true, mfaEnabledAt: true },
  });

  if (!user?.mfaSecret) throw new AppError('ابتدا مرحلهٔ اول را انجام دهید.', 409);
  if (user.mfaEnabledAt) throw new AppError('ورود دومرحله‌ای پیش‌تر فعال شده است.', 409);
  if (!verifyTotp(user.mfaSecret, code)) throw new AppError('کد واردشده درست نیست.', 400);

  const codes = generateRecoveryCodes();

  await prisma.user.update({
    where: { id: userId },
    data: {
      mfaEnabledAt: new Date(),
      mfaRecoveryCodes: codes.map(sha256Hex),
    },
  });

  return codes;
}

/**
 * Turning it off requires a current code, not just a session.
 *
 * Otherwise anyone who walks up to an unlocked laptop can remove the control
 * that exists for exactly that situation.
 */
export async function disable(userId: string, code: string): Promise<void> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { mfaSecret: true, mfaEnabledAt: true, mfaRecoveryCodes: true, mfaRequired: true },
  });

  if (!user?.mfaEnabledAt || !user.mfaSecret) {
    throw new AppError('ورود دومرحله‌ای فعال نیست.', 409);
  }
  if (user.mfaRequired) {
    throw new AppError('ورود دومرحله‌ای این حساب را مدیر سایت لازم کرده است و فقط او می‌تواند خاموشش کند.', 403);
  }

  const accepted =
    verifyTotp(user.mfaSecret, code) || consumeRecoveryCode(user.mfaRecoveryCodes, code) !== null;
  if (!accepted) throw new AppError('کد واردشده درست نیست.', 400);

  await prisma.user.update({
    where: { id: userId },
    data: { mfaSecret: null, mfaEnabledAt: null, mfaRecoveryCodes: [] },
  });
  smsMemberSafely(userId, 'twoStepOff', 'security', nowTokens());
}

/**
 * Finds a matching recovery code and returns the remaining ones.
 *
 * Compared in constant time, and every stored hash is examined rather than
 * breaking on the first match, so the work does not depend on which code was
 * used. Returns null when nothing matched.
 */
function consumeRecoveryCode(hashes: string[], submitted: string): string[] | null {
  const candidate = Buffer.from(sha256Hex(submitted.trim().toUpperCase()), 'utf8');

  let matchedIndex = -1;
  hashes.forEach((hash, index) => {
    const stored = Buffer.from(hash, 'utf8');
    if (stored.length === candidate.length && timingSafeEqual(stored, candidate)) {
      matchedIndex = index;
    }
  });

  return matchedIndex === -1 ? null : hashes.filter((_, index) => index !== matchedIndex);
}

/**
 * Checks a code at sign-in, accepting either a TOTP or a recovery code.
 *
 * A spent recovery code is removed here, which is what makes it single-use.
 */
export async function verifyChallenge(userId: string, code: string): Promise<void> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { mfaSecret: true, mfaEnabledAt: true, mfaRecoveryCodes: true },
  });

  if (!user?.mfaEnabledAt || !user.mfaSecret) {
    throw new AppError('ورود دومرحله‌ای فعال نیست.', 409);
  }

  if (verifyTotp(user.mfaSecret, code)) return;

  const remaining = consumeRecoveryCode(user.mfaRecoveryCodes, code);
  if (remaining === null) throw new AppError('کد واردشده درست نیست.', 401);

  await prisma.user.update({
    where: { id: userId },
    data: { mfaRecoveryCodes: remaining },
  });
}

/**
 * What sign-in still needs once the password is right: a code, setting an
 * authenticator up because staff require one, or nothing.
 */
export async function signInStep(userId: string): Promise<'code' | 'setup' | null> {
  const user = await prisma.user.findFirst({
    where: { id: userId },
    select: { mfaEnabledAt: true, mfaRequired: true },
  });
  if (user?.mfaEnabledAt) return 'code';
  return user?.mfaRequired ? 'setup' : null;
}

export type StaffMfaAction = 'require' | 'reset' | 'off';

/**
 * Two-factor on somebody else's account.
 *
 *   require  It must be on. Without an authenticator yet, every session ends
 *            and the next sign-in leads to setting one up.
 *   reset    The phone is lost: the old authenticator and recovery codes stop
 *            working. If it is required, the next sign-in sets up a new one.
 *   off      Neither set up nor required.
 *
 * The last two leave the password as the only thing on the door, so they end
 * every session, go in the audit log, and the owner is told. An admin may do
 * this for members; another staff account is the super admin's. Nobody does it
 * to their own account: an unlocked screen must not be able to remove it.
 */
export async function setByStaff(
  actor: { userId: string; role: string },
  targetId: string,
  action: StaffMfaAction,
): Promise<{ mfaEnabled: boolean; mfaRequired: boolean }> {
  if (actor.userId === targetId) {
    throw new AppError('ورود دومرحله‌ای حساب خودتان را از صفحهٔ پروفایل تنظیم کنید.', 403);
  }
  const target = await prisma.user.findFirst({
    where: { id: targetId, deletedAt: null },
    select: { id: true, role: true, mfaEnabledAt: true, mfaRequired: true },
  });
  if (!target) throw new AppError('حساب کاربری پیدا نشد.', 404);
  if (target.role !== 'USER' && actor.role !== 'SUPER_ADMIN') {
    throw new AppError('ورود دومرحله‌ای حساب کارکنان را فقط مدیر ارشد تغییر می‌دهد.', 403);
  }

  const clears = action !== 'require';
  await prisma.user.update({
    where: { id: targetId },
    data: {
      ...(clears ? { mfaSecret: null, mfaEnabledAt: null, mfaRecoveryCodes: [] } : {}),
      ...(action === 'reset' ? {} : { mfaRequired: action === 'require' }),
    },
  });
  if (clears || !target.mfaEnabledAt) await revokeAllUserRefreshTokens(targetId);

  await audit(actor.userId, { action: `user.mfa_${action}`, targetType: 'user', targetId });
  notifySafely(targetId, {
    type: 'account.mfa',
    title: clears ? 'ورود دومرحله‌ای شما برداشته شد' : 'ورود دومرحله‌ای برای حساب شما لازم شد',
    body: 'این تغییر را پشتیبانی سایت انجام داد. اگر از آن خبر ندارید، رمز عبورتان را عوض کنید و با ما تماس بگیرید.',
    link: '/dashboard/profile',
  });
  if (clears && target.mfaEnabledAt) smsMemberSafely(targetId, 'twoStepOff', 'security', nowTokens());

  return {
    mfaEnabled: !clears && target.mfaEnabledAt !== null,
    mfaRequired: action === 'reset' ? target.mfaRequired : action === 'require',
  };
}

/** How many recovery codes are left, for the profile page to warn on. */
export async function status(
  userId: string,
): Promise<{ enabled: boolean; required: boolean; recoveryCodesLeft: number }> {
  const user = await prisma.user.findFirst({
    where: { id: userId },
    select: { mfaEnabledAt: true, mfaRequired: true, mfaRecoveryCodes: true },
  });

  return {
    enabled: Boolean(user?.mfaEnabledAt),
    required: Boolean(user?.mfaRequired),
    recoveryCodesLeft: user?.mfaRecoveryCodes.length ?? 0,
  };
}
