import { smsMemberSafely } from './sms/dispatch.js';
import type { Prisma, VerificationDocumentKind } from '@prisma/client';
import { toPage } from '../utils/page.js';
import { searchWhere } from './list-search.js';
import { prisma } from '../config/database.js';
import { logger } from '../config/logger.js';
import { AppError } from '../middleware/errorHandler.js';
import { notifySafely } from './notifications.service.js';
import { isValidNationalId, normalizeIranMobile } from '../utils/persian.js';
import { removeFile, storeFiles, type IncomingFile } from './attachment.service.js';

/**
 * Knowing who somebody is, before they are allowed to sell.
 *
 * Verification gates exactly one thing: putting something up for sale.
 * Opening a shop, listing a product, a service or a book offer, bidding on
 * paid work and selling consulting all require an admin to have looked at
 * the documents and said yes — those are the acts a buyer has to be able to
 * trust.
 *
 * Everything else is free of it and must stay free of it: buying, hiring
 * (posting a job vacancy), applying for a job, posting a project, signing an
 * NDA, browsing the directory. Staff accounts are never asked: the company
 * already knows who they are.
 * Those never prompt, nag or interrupt on verification, and no caller may
 * add this check back for them.
 *
 * One row per account. Identity is not per-listing — verifying the same person
 * twice tells a reviewer nothing new and doubles the queue.
 */

/**
 * The photo identity documents a person may prove who they are with.
 *
 * Any one is enough. The form suggests the easiest one for the person's
 * situation (a citizen with the smart card, one waiting for it, a foreign
 * resident, somebody abroad) and offers the rest as alternatives, because a
 * check that only accepts one document turns away everybody who does not
 * happen to hold it today.
 */
export const IDENTITY_DOCUMENTS: VerificationDocumentKind[] = [
  'NATIONAL_ID_CARD',
  'PASSPORT',
  'DRIVING_LICENCE',
  'BIRTH_CERTIFICATE',
  'RESIDENCE_PERMIT',
];

/** What is missing from a submission, by account kind; empty when complete. */
export function missingDocuments(
  kind: 'INDIVIDUAL' | 'COMPANY',
  supplied: Iterable<VerificationDocumentKind>,
): string[] {
  const have = new Set(supplied);
  const missing: string[] = [];
  if (!IDENTITY_DOCUMENTS.some((document) => have.has(document))) missing.push('IDENTITY_DOCUMENT');
  // A company still needs the operator's own identity: a company cannot be
  // held to anything, and the person acting for it can.
  if (kind === 'COMPANY' && !have.has('COMPANY_REGISTRATION')) missing.push('COMPANY_REGISTRATION');
  return missing;
}

/** A phone the person can be reached on: an Iranian mobile, or abroad any international number. */
function normalizePhone(value: string, residency: VerificationResidency): string | null {
  if (residency !== 'ABROAD') return normalizeIranMobile(value);
  const digits = value.replace(/[\s()-]/g, '');
  return /^\+?\d{8,15}$/.test(digits) ? (digits.startsWith('+') ? digits : `+${digits}`) : null;
}

export type VerificationResidency = 'IR_CITIZEN' | 'IR_RESIDENT' | 'ABROAD';

export interface VerificationInput {
  kind: 'INDIVIDUAL' | 'COMPANY';
  residency?: VerificationResidency;
  legalFirstName: string;
  legalLastName: string;
  nationalId: string;
  phone: string;
  birthDate?: Date;
  province?: string;
  city?: string;
  addressLine?: string;
  companyName?: string;
  companyRegistrationNo?: string;
  companyEconomicCode?: string;
  companyRole?: string;
  companyWebsite?: string;
}

export interface IncomingDocument extends IncomingFile {
  kind: VerificationDocumentKind;
}

/**
 * Submits, or resubmits after a rejection.
 *
 * Resubmission replaces rather than accumulates: a reviewer looking at an
 * account should see the documents being claimed now, not an archaeology of
 * every attempt. The old files are removed from storage in the same breath, so
 * a rejected passport scan does not sit on disk indefinitely.
 */
export async function submitVerification(
  userId: string,
  input: VerificationInput,
  documents: IncomingDocument[],
): Promise<{ id: string; status: string }> {
  const residency = input.residency ?? 'IR_CITIZEN';
  if (residency === 'IR_CITIZEN' && !isValidNationalId(input.nationalId)) {
    // Checked here as well as in the validator so no path can store one that
    // fails the check digit — a reviewer's queue is not the place to discover
    // a typo a computer can catch.
    throw new AppError('کد ملی معتبر نیست.', 400);
  }

  const phone = normalizePhone(input.phone, residency);
  if (!phone) throw new AppError('شمارهٔ تماس معتبر نیست.', 400);

  const existing = await prisma.userVerification.findUnique({
    where: { userId },
    select: { id: true, status: true, documents: { select: { storedName: true } } },
  });

  if (existing?.status === 'APPROVED') {
    throw new AppError('این حساب پیش‌تر تأیید شده است.', 409);
  }
  if (existing?.status === 'PENDING') {
    throw new AppError('درخواست شما در حال بررسی است.', 409);
  }

  const missing = missingDocuments(
    input.kind,
    documents.map((document) => document.kind),
  );
  if (missing.length > 0) {
    const names: Record<string, string> = { IDENTITY_DOCUMENT: 'یک مدرک شناسایی عکس‌دار', COMPANY_REGISTRATION: 'آگهی تأسیس یا ثبت شرکت' };
    throw new AppError(`مدارک الزامی ارسال نشده است: ${missing.map((item) => names[item] ?? item).join('، ')}`, 400);
  }

  // Written before the transaction, because Postgres cannot roll back a file
  // and a half-written row is easier to recover from than an orphaned upload.
  const stored = await storeFiles(documents.map(({ kind: _kind, ...file }) => file));

  try {
    const record = await prisma.$transaction(async (tx) => {
      const data = {
        kind: input.kind,
        status: 'PENDING' as const,
        legalFirstName: input.legalFirstName,
        legalLastName: input.legalLastName,
        residency,
        // A citizen's code is digits only; other identifiers keep their letters.
        nationalId:
          residency === 'IR_CITIZEN'
            ? input.nationalId.replace(/\D/g, '')
            : input.nationalId.replace(/\s/g, '').toUpperCase(),
        phone,
        birthDate: input.birthDate,
        province: input.province,
        city: input.city,
        addressLine: input.addressLine,
        companyName: input.kind === 'COMPANY' ? input.companyName : null,
        companyRegistrationNo: input.kind === 'COMPANY' ? input.companyRegistrationNo : null,
        companyEconomicCode: input.kind === 'COMPANY' ? input.companyEconomicCode : null,
        companyRole: input.kind === 'COMPANY' ? input.companyRole : null,
        companyWebsite: input.kind === 'COMPANY' ? input.companyWebsite : null,
        submittedAt: new Date(),
        // A fresh submission is not yet judged, so last time's verdict must go
        // with it — otherwise a rejection note hangs over a new attempt.
        reviewedAt: null,
        reviewedById: null,
        reviewNote: null,
      };

      const verification = existing
        ? await tx.userVerification.update({ where: { userId }, data })
        : await tx.userVerification.create({ data: { ...data, userId } });

      if (existing) {
        await tx.verificationDocument.deleteMany({ where: { verificationId: verification.id } });
      }

      await tx.verificationDocument.createMany({
        data: stored.map((file, index) => ({
          verificationId: verification.id,
          kind: documents[index].kind,
          originalName: file.originalName,
          storedName: file.storedName,
          mimeType: file.mimeType,
          sizeBytes: file.sizeBytes,
          checksum: file.checksum,
        })),
      });

      return verification;
    });

    // Only once the new documents are safely recorded.
    await Promise.all(
      (existing?.documents ?? []).map((document) => removeFile(document.storedName)),
    );

    return { id: record.id, status: record.status };
  } catch (error) {
    await Promise.all(stored.map((file) => removeFile(file.storedName)));
    throw error;
  }
}

/** What the account holder sees about their own verification. */
export async function getOwnVerification(userId: string) {
  const record = await prisma.userVerification.findUnique({
    where: { userId },
    select: {
      status: true,
      kind: true,
      residency: true,
      legalFirstName: true,
      legalLastName: true,
      companyName: true,
      submittedAt: true,
      reviewedAt: true,
      // The note, but never the internal one — that is staff talking to staff.
      reviewNote: true,
      documents: { select: { id: true, kind: true, originalName: true } },
    },
  });

  return record ?? { status: 'UNVERIFIED' as const };
}

/**
 * The gate every selling action runs through — and only those.
 *
 * Callers on the buying, hiring, applying, project-posting or NDA side must
 * not use it: identity is asked of sellers and bidders, never of the people
 * on the other side of a transaction.
 *
 * Thrown rather than returned as a boolean so a caller cannot forget to check
 * it, and phrased so the answer tells somebody what to do next rather than
 * simply refusing — and names the acts it actually unlocks.
 */
export async function assertVerified(userId: string): Promise<void> {
  const [record, user] = await Promise.all([
    prisma.userVerification.findUnique({ where: { userId }, select: { status: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { staffVouchedAt: true, role: true } }),
  ]);

  if (record?.status === 'APPROVED') return;
  // Staff are known to the company; asking them for an identity card would
  // only stand between an administrator and the screen they came to use.
  if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') return;
  // An account staff opened for somebody they met — an expert, a company — and
  // handed the credentials to. The desk is the check, as for a staff-opened shop.
  if (user?.staffVouchedAt) return;

  const message =
    record?.status === 'PENDING'
      ? 'حساب شما در حال بررسی است. پس از تأیید می‌توانید بفروشید یا پیشنهاد بدهید.'
      : record?.status === 'REJECTED'
        ? 'احراز هویت شما تأیید نشد. لطفاً از پروفایل خود دوباره اقدام کنید.'
        : 'برای فروش یا پیشنهاد دادن، ابتدا احراز هویت را از پیشخوان تکمیل کنید؛ ساده‌ترین مدرک در دسترس شما پیشنهاد می‌شود.';

  throw new AppError(message, 403);
}

/**
 * The staff circuit breaker. Paused accounts cannot post, apply, bid or
 * message; their existing listings stay readable so a reader is not punished
 * for something the author did. SUPER_ADMIN bypass does not apply here — a
 * pause is an operational act, not a permission.
 */
export async function assertMarketplaceAllowed(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { marketplacePaused: true },
  });
  if (user?.marketplacePaused) {
    throw new AppError('دسترسی شما به بازارگاه موقتاً محدود شده است.', 403);
  }
}

// ---------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------

export async function listForReview(query: {
  status?: string;
  search?: string;
  page: number;
  pageSize: number;
}) {
  const where: Prisma.UserVerificationWhereInput = {
    status: (query.status as never) ?? 'PENDING',
    // The legal name, not the account's display name: the whole point of this
    // queue is checking one against the other, so a reviewer holding a
    // document searches what the document says.
    ...searchWhere(query.search, [
      'legalFirstName',
      'legalLastName',
      'companyName',
      ['user', 'email'],
    ]),
  };

  const [items, total] = await Promise.all([
    prisma.userVerification.findMany({
      where,
      orderBy: { submittedAt: 'asc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        status: true,
        kind: true,
        legalFirstName: true,
        legalLastName: true,
        companyName: true,
        submittedAt: true,
        user: { select: { id: true, email: true, marketplacePaused: true } },
      },
    }),
    prisma.userVerification.count({ where }),
  ]);

  return toPage(items, total, query.page, query.pageSize);
}

export async function getForReview(id: string) {
  const record = await prisma.userVerification.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, email: true, firstName: true, lastName: true } },
      reviewedBy: { select: { id: true, firstName: true, lastName: true } },
      documents: { select: { id: true, kind: true, originalName: true, sizeBytes: true } },
    },
  });

  if (!record) throw new AppError('این درخواست پیدا نشد.', 404);
  return record;
}

/**
 * One identity document, for serving back to a reviewer.
 *
 * By document id rather than by stored name: the stored name is a storage key,
 * and handing it to a client makes it part of the API — after which it cannot
 * be changed, and any endpoint taking one has to re-prove it is not being
 * walked. An id the reviewer already holds is both safer and simpler.
 */
export async function getDocumentForReview(documentId: string) {
  const document = await prisma.verificationDocument.findUnique({
    where: { id: documentId },
    select: { storedName: true, mimeType: true, originalName: true },
  });

  if (!document) throw new AppError('این مدرک پیدا نشد.', 404);
  return document;
}

/**
 * Approves or refuses.
 *
 * A rejection without a reason is a dead end: the person cannot tell whether
 * they photographed the wrong document or simply held it at a bad angle, so
 * the note is required for anything other than an approval.
 */
export async function review(
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  reviewer: { userId: string },
  notes: { reviewNote?: string; internalNote?: string },
) {
  if (decision === 'REJECTED' && !notes.reviewNote?.trim()) {
    throw new AppError('برای رد کردن، باید دلیل را بنویسید.', 400);
  }

  const existing = await prisma.userVerification.findUnique({
    where: { id },
    select: { id: true, status: true, userId: true },
  });
  if (!existing) throw new AppError('این درخواست پیدا نشد.', 404);

  const record = await prisma.userVerification.update({
    where: { id },
    data: {
      status: decision,
      reviewedAt: new Date(),
      reviewedById: reviewer.userId,
      reviewNote: notes.reviewNote,
      internalNote: notes.internalNote,
    },
  });

    notifySafely(existing.userId, {
    type: 'verification.decision',
    title: decision === 'APPROVED' ? 'احراز هویت تأیید شد' : 'احراز هویت تأیید نشد',
    body:
      decision === 'APPROVED'
        ? 'هویت شما تأیید شد و دسترسی کامل بازارگاه برای شما فعال است.'
        : `اطلاعات ارسالی تأیید نشد${notes.reviewNote ? `: ${notes.reviewNote.slice(0, 120)}` : '.'}`,
    link: '/dashboard/verification',
  });
  smsMemberSafely(existing.userId, 'verification', 'alert', {
    token: decision === 'APPROVED' ? 'تأیید' : 'رد',
  });

// There is no audit table yet, and "who approved this identity?" is a
  // question somebody will eventually need answered.
  logger.info(
    { verificationId: id, subjectUserId: existing.userId, from: existing.status, to: decision, actorId: reviewer.userId },
    'Verification reviewed',
  );

  return record;
}
