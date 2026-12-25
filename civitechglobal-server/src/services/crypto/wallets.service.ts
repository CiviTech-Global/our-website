import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { AppError } from '../../middleware/errorHandler.js';
import { normalizeIban } from '../../utils/iban.js';
import { comparePassword } from '../../utils/password.js';
import { audit } from '../marketplace-ops.service.js';
import { notifySafely } from '../notifications.service.js';
import { isAddress } from './address.js';
import { NETWORKS, type Network, type Wallets } from './coins.js';

/**
 * Whose wallet a payment goes to: the company's, and each partner's own.
 *
 * Public addresses only. Nothing in this application asks for, stores or
 * could use a private key or a recovery phrase.
 *
 * Changing one redirects money, so every change takes the account's password
 * again and tells the account it happened.
 */

const address = (network: Network) =>
  z
    .string()
    .trim()
    .max(100)
    .transform((value) => ((network === 'BSC' || network === 'ETH') && isAddress(network, value) ? value.toLowerCase() : value))
    .refine((value) => value === '' || isAddress(network, value), `نشانی کیف پول ${network} معتبر نیست`)
    .optional();

/**
 * A change to somebody's wallets. An empty string removes an address; a
 * network left out keeps the one it has, because an app older than the
 * network does not know to send it.
 */
export const walletsSchema = z
  .object(Object.fromEntries(NETWORKS.map((network) => [network, address(network)])) as Record<Network, ReturnType<typeof address>>)
  .strict();

const applyWallets = (current: Wallets, change: Wallets): Wallets => {
  const next = { ...current, ...change };
  return Object.fromEntries(NETWORKS.flatMap((network) => (next[network] ? [[network, next[network]]] : [])));
};

/** What is stored, checked again on the way out: a broken row pays nobody. */
export function readWallets(value: unknown): Wallets {
  const parsed = walletsSchema.safeParse(value ?? {});
  return parsed.success ? applyWallets({}, parsed.data) : {};
}

export const hasWallet = (wallets: Wallets) => Object.keys(wallets).length > 0;
export const walletsJson = (wallets: Wallets) => (hasWallet(wallets) ? (wallets as Prisma.InputJsonValue) : Prisma.DbNull);

async function assertPassword(userId: string, password: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { password: true } });
  if (!user || !(await comparePassword(password, user.password))) throw new AppError('رمز عبور درست نیست.', 403);
}

// ---------------------------------------------------------------------------
// The company's own
// ---------------------------------------------------------------------------

const SETTING_KEY = 'crypto_payments';

const settingSchema = z.object({ enabled: z.boolean(), wallets: walletsSchema });

export interface CryptoSettings {
  enabled: boolean;
  wallets: Wallets;
}

/** Off until a super admin has switched it on. */
export async function getCryptoSettings(): Promise<CryptoSettings> {
  const row = await prisma.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  const parsed = settingSchema.safeParse(row?.value);
  return parsed.success ? { ...parsed.data, wallets: applyWallets({}, parsed.data.wallets) } : { enabled: false, wallets: {} };
}

/** Whether crypto can be offered to anybody at all. */
export async function cryptoIsOn(): Promise<boolean> {
  const { enabled, wallets } = await getCryptoSettings();
  return enabled && hasWallet(wallets);
}

export async function saveCryptoSettings(actorId: string, change: CryptoSettings, password: string): Promise<CryptoSettings> {
  await assertPassword(actorId, password);
  const before = await getCryptoSettings();
  const input = { enabled: change.enabled, wallets: applyWallets(before.wallets, change.wallets) };
  if (input.enabled && !hasWallet(input.wallets)) throw new AppError('برای فعال کردن، دست‌کم یک نشانی کیف پول لازم است.', 400);
  const value = { enabled: input.enabled, wallets: input.wallets } as Prisma.InputJsonValue;
  await prisma.siteSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value, updatedById: actorId },
    update: { value, updatedById: actorId },
  });
  await audit(actorId, {
    action: 'crypto.settings',
    targetType: 'payment',
    targetId: SETTING_KEY,
    meta: { before: { ...before }, after: { ...input } } as Prisma.InputJsonValue,
  });
  const admins = await prisma.user.findMany({ where: { role: 'SUPER_ADMIN', deletedAt: null }, select: { id: true } });
  for (const admin of admins) {
    notifySafely(admin.id, {
      type: 'crypto.settings',
      title: 'تنظیمات پرداخت رمزارز تغییر کرد',
      body: 'اگر این تغییر را نمی‌شناسید، فوراً نشانی‌های کیف پول را بررسی کنید.',
      link: '/admin/crypto',
    });
  }
  return input;
}

// ---------------------------------------------------------------------------
// Everybody else's: a person's, a company's, a shop's or an expert's
// ---------------------------------------------------------------------------

export const PAYEE_KINDS = ['user', 'company', 'shop', 'expert'] as const;
export type PayeeKind = (typeof PAYEE_KINDS)[number];

export interface PayeeInput {
  iban: string | null;
  wallets: Wallets;
  password: string;
}

const PAYOUT = { id: true, payoutIban: true, payoutWallets: true } as const;
type PayoutRow = { id: string; payoutIban: string | null; payoutWallets: unknown };

const payeeOf = (kind: PayeeKind, row: PayoutRow, name: string) => ({
  kind,
  id: row.id,
  name,
  iban: row.payoutIban,
  wallets: readWallets(row.payoutWallets),
});
export type Payee = ReturnType<typeof payeeOf>;

const fullName = (user: { firstName: string; lastName: string }) => `${user.firstName} ${user.lastName}`.trim();

export async function listOwnPayees(userId: string): Promise<Payee[]> {
  const [user, company, shops, expert] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { ...PAYOUT, firstName: true, lastName: true } }),
    prisma.company.findUnique({ where: { ownerId: userId }, select: { ...PAYOUT, name: true } }),
    prisma.business.findMany({ where: { ownerId: userId }, orderBy: { createdAt: 'asc' }, select: { ...PAYOUT, name: true } }),
    prisma.expert.findUnique({ where: { userId }, select: { ...PAYOUT, fullName: true } }),
  ]);
  return [
    payeeOf('user', user, fullName(user)),
    ...(company ? [payeeOf('company', company, company.name)] : []),
    ...shops.map((shop) => payeeOf('shop', shop, shop.name)),
    ...(expert ? [payeeOf('expert', expert, expert.fullName)] : []),
  ];
}

export async function saveOwnPayee(userId: string, kind: PayeeKind, id: string, input: PayeeInput): Promise<void> {
  await assertPassword(userId, input.password);
  const own = (await listOwnPayees(userId)).find((payee) => payee.kind === kind && payee.id === id);
  if (!own) throw new AppError('این مورد پیدا نشد.', 404);
  const data = {
    payoutIban: input.iban ? normalizeIban(input.iban) : null,
    payoutWallets: walletsJson(applyWallets(own.wallets, input.wallets)),
  };
  const save = {
    user: () => prisma.user.updateMany({ where: { AND: [{ id }, { id: userId }] }, data }),
    company: () => prisma.company.updateMany({ where: { id, ownerId: userId }, data }),
    shop: () => prisma.business.updateMany({ where: { id, ownerId: userId }, data }),
    expert: () => prisma.expert.updateMany({ where: { id, userId }, data }),
  };
  const { count } = await save[kind]();
  if (count === 0) throw new AppError('این مورد پیدا نشد.', 404);
  notifySafely(userId, {
    type: 'payout.changed',
    title: 'اطلاعات دریافت پول شما تغییر کرد',
    body: 'اگر این تغییر را شما انجام نداده‌اید، رمز عبور خود را عوض کنید و به ما خبر دهید.',
    link: '/dashboard/payouts',
  });
}

/** Whoever a stored "kind:id" names, as they are now. Null when they are gone. */
export async function findPayee(ref: string | null | undefined): Promise<Payee | null> {
  const [kind, id] = (ref ?? '').split(':');
  if (!id) return null;
  switch (kind) {
    case 'user': {
      const row = await prisma.user.findFirst({ where: { id, deletedAt: null }, select: { ...PAYOUT, firstName: true, lastName: true } });
      return row && payeeOf(kind, row, fullName(row));
    }
    case 'company': {
      const row = await prisma.company.findUnique({ where: { id }, select: { ...PAYOUT, name: true } });
      return row && payeeOf(kind, row, row.name);
    }
    case 'shop': {
      const row = await prisma.business.findUnique({ where: { id }, select: { ...PAYOUT, name: true } });
      return row && payeeOf(kind, row, row.name);
    }
    case 'expert': {
      const row = await prisma.expert.findUnique({ where: { id }, select: { ...PAYOUT, fullName: true } });
      return row && payeeOf(kind, row, row.fullName);
    }
    default:
      return null;
  }
}

/** For the desk, choosing whose share a bill carries. Never the addresses. */
export async function searchPayees(term: string) {
  const like = { contains: term, mode: 'insensitive' as const };
  // A person's name is two columns: "Sara Ahmadi" is in neither, so each word
  // is looked for on its own.
  const words = term.split(/\s+/).map((word) => ({ contains: word, mode: 'insensitive' as const }));
  const [users, companies, shops, experts] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null, AND: words.map((word) => ({ OR: [{ firstName: word }, { lastName: word }, { email: word }] })) },
      take: 6,
      select: { ...PAYOUT, firstName: true, lastName: true },
    }),
    prisma.company.findMany({ where: { name: like }, take: 6, select: { ...PAYOUT, name: true } }),
    prisma.business.findMany({ where: { name: like }, take: 6, select: { ...PAYOUT, name: true } }),
    prisma.expert.findMany({ where: { fullName: like }, take: 6, select: { ...PAYOUT, fullName: true } }),
  ]);
  return [
    ...experts.map((row) => payeeOf('expert', row, row.fullName)),
    ...companies.map((row) => payeeOf('company', row, row.name)),
    ...shops.map((row) => payeeOf('shop', row, row.name)),
    ...users.map((row) => payeeOf('user', row, fullName(row))),
  ].map(({ iban, wallets, ...payee }) => ({ ...payee, hasIban: Boolean(iban), networks: Object.keys(wallets) }));
}
