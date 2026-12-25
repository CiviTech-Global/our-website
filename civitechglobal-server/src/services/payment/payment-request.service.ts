import type { PaymentStatus, Prisma, RevenueStream } from '@prisma/client';
import { openStoredFile, removeFile, storeFiles, type IncomingFile } from '../attachment.service.js';
import { prisma } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { toPage } from '../../utils/page.js';
import { generateTrackingCode } from '../insurance-request.service.js';
import { audit } from '../marketplace-ops.service.js';
import { notifySafely, notifyStaffSafely } from '../notifications.service.js';
import { cryptoShare, sharesJson } from '../crypto/checkout.service.js';
import { findPayee } from '../crypto/wallets.service.js';
import { assertPaymentsReady, driverByName, driverFor, type PayMethod } from './index.js';
import { beneficiarySplit, partnerCommissionPercent } from './partner-split.js';
import { postSettlementForReference } from './settlement.service.js';

/**
 * Payment requests: bills the desk issues for work the platform arranged.
 *
 * A consultation is scheduled by phone, a freelance contract is agreed in a
 * thread — neither flow takes money itself, by documented decision (the
 * ConsultationRequest is not a booking; the award lifecycle keeps money out of
 * scope). This service is where the money for those arrangements lives: staff
 * issue a request with a price and, optionally, a partner's Sheba; the payer
 * follows the link and pays through the gateway; the partner's share settles
 * straight to their account at transaction time and the commission stays with
 * the platform.
 *
 * The payer side is code-gated, like the public intake forms: the link is the
 * credential, no account needed. One live bill per thing — a consultation or
 * an award can be billed once, enforced by the unique keys on the link
 * columns.
 */

/** Persian owns the root; the other languages sit under their prefix. */
export function payUrl(code: string, locale = 'fa'): string {
  return `${appOrigin()}${locale === 'fa' ? '' : `/${locale}`}/pay?code=${encodeURIComponent(code)}`;
}

function appOrigin(): string {
  return env.APP_URL.replace(/\/+$/, '');
}

export interface InvoiceItemInput {
  description: string;
  quantity: number;
  /** IRT per unit. */
  unitAmount: bigint;
}

export interface CreatePaymentRequestInput {
  title: string;
  description?: string;
  /** The one-line bill's amount. Computed from `items` (+ vatAmount) when those are given. */
  amount?: bigint;
  /** Invoice lines; their sum + vatAmount becomes the frozen total. */
  items?: InvoiceItemInput[];
  /** VAT, inside the computed total. */
  vatAmount?: bigint;
  /** Which revenue stream a settled payment books to; derived from the links when absent. */
  revenueStream?: RevenueStream;
  currency: 'IRT';
  payerUserId?: string;
  consultationRequestId?: string;
  awardId?: string;
  beneficiaryIban?: string;
  beneficiaryName?: string;
  /** Whose share it carries, when they have an account: "expert:<id>" and so on. */
  payee?: string;
  /** Absent: the link never ends. */
  expiresInHours?: number;
  customerName?: string;
  customerPhone?: string;
  allowUploads?: boolean;
}

async function assertLinkTargets(input: CreatePaymentRequestInput): Promise<void> {
  if (input.payerUserId) {
    const payer = await prisma.user.findFirst({ where: { id: input.payerUserId }, select: { id: true } });
    if (!payer) throw new AppError('حساب payer پیدا نشد.', 404);
  }
  if (input.consultationRequestId) {
    const consultation = await prisma.consultationRequest.findFirst({
      where: { id: input.consultationRequestId },
      select: { id: true, paymentRequestId: true, expertId: true },
    });
    if (!consultation) throw new AppError('درخواست مشاوره پیدا نشد.', 404);
    if (consultation.paymentRequestId) {
      throw new AppError('برای این درخواست قبلاً صورتحساب صادر شده است.', 409);
    }
    // The expert is the default beneficiary: staff override by naming one.
    if (!input.beneficiaryIban && consultation.expertId) input.payee ??= `expert:${consultation.expertId}`;
  }
  if (input.payee) {
    const payee = await findPayee(input.payee);
    if (!payee) throw new AppError('دریافت‌کنندهٔ سهم پیدا نشد.', 404);
    input.beneficiaryIban ??= payee.iban ?? undefined;
    input.beneficiaryName ??= payee.name;
  }
  if (input.awardId) {
    const award = await prisma.marketplaceAward.findFirst({
      where: { id: input.awardId },
      select: { id: true, paymentRequestId: true },
    });
    if (!award) throw new AppError('قرارداد پیدا نشد.', 404);
    if (award.paymentRequestId) {
      throw new AppError('برای این قرارداد قبلاً صورتحساب صادر شده است.', 409);
    }
  }
}

// ---------------------------------------------------------------------------
// Whether a link still works
// ---------------------------------------------------------------------------

export type PaymentLinkState = 'ACTIVE' | 'PAID' | 'EXPIRED' | 'CANCELLED';

interface LinkClock {
  paidAt: Date | null;
  cancelledAt: Date | null;
  expiresAt: Date | null;
}

const hasEnded = (row: LinkClock) => row.expiresAt !== null && row.expiresAt.getTime() <= Date.now();

/** One answer for every reader. Paid first: that is a fact and outlives the link. */
export function linkState(row: LinkClock): PaymentLinkState {
  if (row.paidAt) return 'PAID';
  if (row.cancelledAt) return 'CANCELLED';
  return hasEnded(row) ? 'EXPIRED' : 'ACTIVE';
}

/**
 * Whether the page still shows its documents. Paying does not end the page,
 * and it does not extend it either.
 */
const documentsOpen = (row: LinkClock) => !row.cancelledAt && !hasEnded(row);

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000);

function stateWhere(state: PaymentLinkState): Prisma.PaymentRequestWhereInput {
  const now = new Date();
  switch (state) {
    case 'PAID':
      return { paidAt: { not: null } };
    case 'CANCELLED':
      return { paidAt: null, cancelledAt: { not: null } };
    case 'EXPIRED':
      return { paidAt: null, cancelledAt: null, expiresAt: { lte: now } };
    case 'ACTIVE':
      return { paidAt: null, cancelledAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
  }
}

/** Files somebody holding only the link may leave on one page. */
const MAX_CUSTOMER_FILES = 20;

const FILE_SELECT = { id: true, fromCustomer: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } as const;

/**
 * The frozen total. With items it is computed — sum of the lines plus VAT —
 * so the total can never disagree with the lines the payer is shown; without
 * them it is the one-line bill's own amount. The route validator enforces
 * exactly one of the two; the checks here are the service's own backstop.
 */
function invoiceTotal(input: CreatePaymentRequestInput): bigint {
  if (input.items?.length) {
    const lines = input.items.reduce((sum, item) => sum + item.unitAmount * BigInt(item.quantity), 0n);
    return lines + (input.vatAmount ?? 0n);
  }
  if (input.amount === undefined || input.amount <= 0n) {
    throw new AppError('مبلغ صورتحساب باید بیشتر از صفر باشد.', 400);
  }
  return input.amount;
}

export async function createPaymentRequest(staffId: string, raw: CreatePaymentRequestInput, files: IncomingFile[] = []) {
  const input = { ...raw };
  await assertLinkTargets(input);
  const amount = invoiceTotal(input);
  const stored = await storeFiles(files);

  // A rare retry after a unique-code collision should not bill twice; the
  // link unique keys make the second insert fail loudly instead.
  const create = prisma.paymentRequest.create({
    data: {
      code: generateTrackingCode(),
      title: input.title,
      description: input.description ?? null,
      amount,
      vatAmount: input.vatAmount ?? null,
      revenueStream: input.revenueStream ?? null,
      currency: input.currency,
      payerUserId: input.payerUserId ?? null,
      consultationRequestId: input.consultationRequestId ?? null,
      awardId: input.awardId ?? null,
      beneficiaryIban: input.beneficiaryIban ?? null,
      beneficiaryName: input.beneficiaryName ?? null,
      payee: input.payee ?? null,
      createdById: staffId,
      expiresAt: input.expiresInHours ? hoursFromNow(input.expiresInHours) : null,
      customerName: input.customerName || null,
      customerPhone: input.customerPhone || null,
      allowUploads: input.allowUploads ?? false,
      files: stored.length ? { create: stored.map((file) => ({ ...file, fromCustomer: false })) } : undefined,
      items: input.items?.length
        ? {
            create: input.items.map((item) => ({
              description: item.description,
              quantity: item.quantity,
              unitAmount: item.unitAmount,
            })),
          }
        : undefined,
    },
    select: { id: true, code: true, expiresAt: true },
  });
  const request = await create.catch(async (error: unknown) => {
    await Promise.all(stored.map((file) => removeFile(file.storedName)));
    throw error;
  });

  return { ...request, amount: amount.toString(), payUrl: payUrl(request.code) };
}

export async function listPaymentRequests(query: {
  page: number;
  pageSize: number;
  search?: string;
  paid?: 'true' | 'false';
  state?: PaymentLinkState;
}) {
  const where: Prisma.PaymentRequestWhereInput = {
    // Under AND: both this and the search below bring an OR of their own.
    ...(query.state ? { AND: [stateWhere(query.state)] } : {}),
    ...(query.search
      ? {
          OR: [
            { code: { contains: query.search, mode: 'insensitive' as const } },
            { title: { contains: query.search, mode: 'insensitive' as const } },
            { beneficiaryName: { contains: query.search, mode: 'insensitive' as const } },
            { customerName: { contains: query.search, mode: 'insensitive' as const } },
            { customerPhone: { contains: query.search } },
          ],
        }
      : {}),
    ...(query.paid === 'true' ? { paidAt: { not: null } } : {}),
    ...(query.paid === 'false' ? { paidAt: null } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.paymentRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        code: true,
        title: true,
        amount: true,
        currency: true,
        beneficiaryName: true,
        beneficiaryIban: true,
        paidAt: true,
        expiresAt: true,
        cancelledAt: true,
        openedAt: true,
        customerName: true,
        customerPhone: true,
        createdAt: true,
        _count: { select: { files: { where: { fromCustomer: true } } } },
        payerUser: { select: { firstName: true, lastName: true } },
        // The Sheba is a bank account: visible to staff only, which this
        // list is — but masked anyway, the last four digits suffice to
        // confirm which account a share went to.
      },
    }),
    prisma.paymentRequest.count({ where }),
  ]);

  return toPage(
    items.map(({ _count, ...item }) => ({
      ...item,
      state: linkState(item),
      payUrl: payUrl(item.code),
      customerFiles: _count.files,
      amount: item.amount.toString(),
      beneficiaryIban: item.beneficiaryIban ? `…${item.beneficiaryIban.slice(-4)}` : null,
      payerName: item.payerUser ? [item.payerUser.firstName, item.payerUser.lastName].filter(Boolean).join(' ') : null,
      payerUser: undefined,
    })),
    total,
    query.page,
    query.pageSize,
  );
}

/** Everything about one link, for the desk. */
export async function getPaymentRequest(id: string) {
  const row = await prisma.paymentRequest.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      title: true,
      description: true,
      amount: true,
      currency: true,
      paidAt: true,
      expiresAt: true,
      cancelledAt: true,
      openedAt: true,
      customerName: true,
      customerPhone: true,
      allowUploads: true,
      beneficiaryName: true,
      createdAt: true,
      createdBy: { select: { firstName: true, lastName: true } },
      files: { orderBy: { createdAt: 'asc' }, select: FILE_SELECT },
      intents: {
        orderBy: { createdAt: 'desc' },
        select: { id: true, status: true, driver: true, reference: true, failureReason: true, createdAt: true, settledAt: true },
      },
    },
  });
  if (!row) throw new AppError('این صورتحساب پیدا نشد.', 404);
  const { createdBy, ...rest } = row;
  return {
    ...rest,
    priceOpen: await priceIsOpen(row.id),
    history: await linkHistory(row.id),
    amount: row.amount.toString(),
    state: linkState(row),
    payUrl: payUrl(row.code),
    createdByName: createdBy ? `${createdBy.firstName} ${createdBy.lastName}`.trim() : null,
  };
}

/**
 * Whether the price may still change. An attempt at the gateway carries the
 * price it began with, so once there is one that has not failed, a new price
 * needs a new link. An invoice with lines is priced by its lines.
 */
async function priceIsOpen(id: string): Promise<boolean> {
  const closed = await prisma.paymentRequest.count({
    where: { id, OR: [{ paidAt: { not: null } }, { items: { some: {} } }, { intents: { some: { status: { not: 'FAILED' } } } }] },
  });
  return closed === 0;
}

/** What staff did to a link after making it, newest first. */
async function linkHistory(id: string) {
  const entries = await prisma.marketplaceAuditEntry.findMany({
    where: { targetType: 'payment', targetId: id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, action: true, actorId: true, meta: true, createdAt: true },
  });
  const actors = await prisma.user.findMany({
    where: { id: { in: [...new Set(entries.map((entry) => entry.actorId))] } },
    select: { id: true, firstName: true, lastName: true },
  });
  const names = new Map(actors.map((actor) => [actor.id, `${actor.firstName} ${actor.lastName}`.trim()]));
  return entries.map(({ actorId, ...entry }) => ({ ...entry, by: names.get(actorId) ?? null }));
}

const record = (staffId: string, id: string, action: string, meta: Prisma.InputJsonObject) =>
  audit(staffId, { action: `payment_link.${action}`, targetType: 'payment', targetId: id, meta });

export interface UpdatePaymentRequestInput {
  expiresInHours?: number | null;
  cancelled?: boolean;
  allowUploads?: boolean;
  title?: string;
  description?: string;
  amount?: bigint;
  customerName?: string;
  customerPhone?: string;
}

export async function updatePaymentRequest(staffId: string, id: string, input: UpdatePaymentRequestInput) {
  const row = await prisma.paymentRequest.findUnique({
    where: { id },
    select: { id: true, amount: true, title: true, paidAt: true, enrollment: { select: { id: true } } },
  });
  if (!row) throw new AppError('این صورتحساب پیدا نشد.', 404);
  // A registration's bill holds a seat, so it moves with the registration.
  if (row.enrollment && !row.paidAt) {
    throw new AppError('این صورتحساب مربوط به ثبت‌نام یک دوره است؛ آن را از صفحهٔ دوره‌ها مدیریت کنید.', 409);
  }
  if (input.cancelled && row.paidAt) throw new AppError('این صورتحساب پرداخت شده و لغو نمی‌شود.', 409);

  const { title, description, amount, customerName, customerPhone } = input;
  // What was paid for is a record, not a draft.
  if (row.paidAt && [title, description, amount].some((value) => value !== undefined)) {
    throw new AppError('این صورتحساب پرداخت شده و متن و مبلغ آن تغییر نمی‌کند.', 409);
  }
  const newPrice = amount !== undefined && amount !== row.amount;
  if (newPrice && !(await priceIsOpen(id))) {
    throw new AppError('پرداخت این صفحه آغاز شده است؛ برای مبلغ تازه یک پیوند تازه بسازید.', 409);
  }

  await prisma.paymentRequest.update({
    where: { id },
    data: {
      title,
      amount,
      ...(description === undefined ? {} : { description: description || null }),
      ...(customerName === undefined ? {} : { customerName: customerName || null }),
      ...(customerPhone === undefined ? {} : { customerPhone: customerPhone || null }),
      ...(input.expiresInHours === undefined
        ? {}
        : { expiresAt: input.expiresInHours === null ? null : hoursFromNow(input.expiresInHours) }),
      ...(input.cancelled === undefined ? {} : { cancelledAt: input.cancelled ? new Date() : null }),
      ...(input.allowUploads === undefined ? {} : { allowUploads: input.allowUploads }),
    },
  });
  const action =
    input.cancelled !== undefined
      ? input.cancelled
        ? 'cancelled'
        : 'reopened'
      : input.expiresInHours !== undefined
        ? 'extended'
        : 'edited';
  await record(staffId, id, action, {
    ...(newPrice ? { amountFrom: row.amount.toString(), amountTo: amount.toString() } : {}),
    ...(title !== undefined && title !== row.title ? { titleFrom: row.title, titleTo: title } : {}),
    ...(input.expiresInHours === undefined ? {} : { hours: input.expiresInHours }),
    ...(input.allowUploads === undefined ? {} : { allowUploads: input.allowUploads }),
  });
  return getPaymentRequest(id);
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

async function attach(paymentRequestId: string, files: IncomingFile[], fromCustomer: boolean) {
  if (files.length === 0) throw new AppError('فایلی انتخاب نشده است.', 400);
  const stored = await storeFiles(files);
  try {
    await prisma.paymentRequestFile.createMany({ data: stored.map((file) => ({ ...file, paymentRequestId, fromCustomer })) });
  } catch (error) {
    await Promise.all(stored.map((file) => removeFile(file.storedName)));
    throw error;
  }
}

export async function addStaffFiles(staffId: string, id: string, files: IncomingFile[]) {
  const row = await prisma.paymentRequest.findUnique({ where: { id }, select: { id: true } });
  if (!row) throw new AppError('این صورتحساب پیدا نشد.', 404);
  await attach(id, files, false);
  await record(staffId, id, 'files_added', { names: files.map((file) => file.originalName) });
  return getPaymentRequest(id);
}

export async function removeRequestFile(staffId: string, id: string, fileId: string) {
  const file = await prisma.paymentRequestFile.findFirst({
    where: { id: fileId, paymentRequestId: id },
    select: { id: true, storedName: true, originalName: true, paymentRequest: { select: { paidAt: true } } },
  });
  if (!file) throw new AppError('فایل پیدا نشد.', 404);
  // Part of what was agreed and paid for.
  if (file.paymentRequest.paidAt) throw new AppError('این صورتحساب پرداخت شده و فایل‌های آن حذف نمی‌شود.', 409);
  await prisma.paymentRequestFile.delete({ where: { id: file.id } });
  await removeFile(file.storedName);
  await record(staffId, id, 'file_removed', { names: [file.originalName] });
  return getPaymentRequest(id);
}

/** From the page: whoever holds the link, while it works. */
export async function addCustomerFiles(code: string, files: IncomingFile[]) {
  const row = await prisma.paymentRequest.findFirst({
    where: { code },
    select: {
      id: true,
      title: true,
      createdById: true,
      allowUploads: true,
      paidAt: true,
      cancelledAt: true,
      expiresAt: true,
      _count: { select: { files: { where: { fromCustomer: true } } } },
    },
  });
  if (!row) throw new AppError('این صورتحساب پیدا نشد.', 404);
  if (!documentsOpen(row)) throw new AppError(LINK_ENDED, 410);
  if (!row.allowUploads) throw new AppError('ارسال فایل برای این صفحه فعال نیست.', 403);
  if (row._count.files + files.length > MAX_CUSTOMER_FILES) {
    throw new AppError(`در این صفحه حداکثر ${MAX_CUSTOMER_FILES} فایل می‌توان فرستاد.`, 409);
  }
  await attach(row.id, files, true);
  if (row.createdById) {
    notifySafely(row.createdById, {
      type: 'payment_request.files',
      title: 'مشتری فایل فرستاد',
      body: row.title,
      link: deskLink(row.id),
    });
  }
  return paymentRequestStatus(code);
}

const SERVED_FILE = { storedName: true, originalName: true, mimeType: true } as const;

export async function openRequestFile(id: string, fileId: string) {
  const file = await prisma.paymentRequestFile.findFirst({ where: { id: fileId, paymentRequestId: id }, select: SERVED_FILE });
  if (!file) throw new AppError('فایل پیدا نشد.', 404);
  return { ...file, object: await openStoredFile(file.storedName) };
}

export async function openPublicFile(code: string, fileId: string) {
  const file = await prisma.paymentRequestFile.findFirst({
    where: { id: fileId, paymentRequest: { code } },
    select: { ...SERVED_FILE, paymentRequest: { select: { paidAt: true, cancelledAt: true, expiresAt: true } } },
  });
  if (!file) throw new AppError('فایل پیدا نشد.', 404);
  if (!documentsOpen(file.paymentRequest)) throw new AppError(LINK_ENDED, 410);
  return { ...file, object: await openStoredFile(file.storedName) };
}

const LINK_ENDED = 'مهلت این صفحه به پایان رسیده است.';

/** The page of one link at the desk. */
const deskLink = (id: string) => `/admin/payment-links?open=${id}`;

/** The first time the page is opened by somebody who is not staff. */
export async function markOpened(code: string): Promise<void> {
  await prisma.paymentRequest.updateMany({ where: { code, openedAt: null }, data: { openedAt: new Date() } });
}

/** What the payer sees: enough to pay, nothing they should not. */
export async function paymentRequestStatus(code: string) {
  const request = await prisma.paymentRequest.findFirst({
    where: { code },
    select: {
      code: true,
      title: true,
      description: true,
      amount: true,
      vatAmount: true,
      currency: true,
      paidAt: true,
      expiresAt: true,
      cancelledAt: true,
      allowUploads: true,
      files: { orderBy: { createdAt: 'asc' }, select: FILE_SELECT },
      items: { orderBy: { createdAt: 'asc' }, select: { description: true, quantity: true, unitAmount: true } },
      intents: { where: { status: 'SUCCEEDED' }, take: 1, select: { reference: true } },
    },
  });
  if (!request) throw new AppError('این صورتحساب پیدا نشد.', 404);

  const state = linkState(request);
  const open = documentsOpen(request);

  // The invoice view: the lines the total was computed from, with the VAT
  // kept apart so the page can show it as its own row.
  const lines = request.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitAmount: item.unitAmount.toString(),
    lineTotal: (item.unitAmount * BigInt(item.quantity)).toString(),
  }));
  const subtotal = request.items.reduce((sum, item) => sum + item.unitAmount * BigInt(item.quantity), 0n);

  return {
    code: request.code,
    state,
    expiresAt: request.expiresAt,
    title: request.title,
    amount: request.amount.toString(),
    currency: request.currency,
    paid: request.paidAt !== null,
    paidAt: request.paidAt,
    /** The gateway's number for the payment, for the payer's receipt. */
    receipt: request.paidAt ? (request.intents[0]?.reference ?? null) : null,
    // A temporary page that has ended says so and shows its receipt, and
    // nothing of what was on it.
    description: open ? request.description : null,
    vatAmount: open ? (request.vatAmount?.toString() ?? null) : null,
    subtotal: open && request.items.length ? subtotal.toString() : null,
    items: open ? lines : [],
    files: open ? request.files : [],
    allowUploads: open && request.allowUploads,
  };
}

/**
 * Begin paying a bill. One row per attempt, as everywhere else in this
 * module: an abandoned link tried twice is two PaymentIntents.
 */
export async function startPayment(code: string, locale?: string, method: PayMethod = 'card') {
  const request = await prisma.paymentRequest.findFirst({
    where: { code },
    select: {
      id: true,
      code: true,
      title: true,
      amount: true,
      currency: true,
      paidAt: true,
      expiresAt: true,
      cancelledAt: true,
      payerUserId: true,
      beneficiaryIban: true,
      payee: true,
      enrollment: { select: { id: true } },
    },
  });
  if (!request) throw new AppError('این صورتحساب پیدا نشد.', 404);
  if (request.paidAt) throw new AppError('این صورتحساب قبلاً پرداخت شده است.', 409);
  if (linkState(request) !== 'ACTIVE') throw new AppError(LINK_ENDED, 410);
  // A registration is confirmed by its payment, so a gateway that says "paid"
  // without taking money would give the seat away.
  if (request.enrollment) assertPaymentsReady(method === 'crypto');

  const percent = partnerCommissionPercent();
  const splits = method === 'card' ? beneficiarySplit(request.amount, percent, request.beneficiaryIban) : undefined;
  const shares = method === 'crypto' ? cryptoShare(request.amount, percent, await findPayee(request.payee)) : undefined;

  const returnUrl = payUrl(request.code, locale);
  const driver = driverFor(method);
  const started = await driver.start({
    orderCode: request.code,
    amount: request.amount,
    currency: request.currency,
    returnUrl,
    description: request.title,
    splits,
  });

  await prisma.paymentIntent.create({
    data: {
      purpose: 'PAYMENT_REQUEST',
      paymentRequestId: request.id,
      payerUserId: request.payerUserId,
      driver: driver.name,
      status: started.status,
      amount: request.amount,
      currency: request.currency,
      reference: started.reference,
      redirectUrl: started.redirectUrl,
      buyerReturnUrl: returnUrl,
      splits: splits
        ? (splits.map((s) => ({ iban: s.iban, amount: s.amount.toString() })) as Prisma.InputJsonValue)
        : shares && sharesJson(shares),
    },
  });

  return { redirectUrl: started.redirectUrl, reference: started.reference };
}

/**
 * Ask the gateway whether the money arrived, and mark the bill paid once.
 * Safe to call repeatedly; the gateway callback and the payer's return page
 * both land here.
 */
export async function confirmPayment(reference: string) {
  const intent = await prisma.paymentIntent.findFirst({
    where: { reference, purpose: 'PAYMENT_REQUEST' },
    select: {
      id: true,
      driver: true,
      status: true,
      paymentRequest: { select: { id: true, code: true, title: true, amount: true, paidAt: true, createdById: true } },
    },
  });
  if (!intent?.paymentRequest) throw new AppError('این پرداخت پیدا نشد.', 404);
  const request = intent.paymentRequest;

  if (request.paidAt) {
    // Already settled: make sure the books exist anyway — idempotent, and it
    // is what retries a posting that failed after the money was confirmed.
    await postSettlementForReference(reference);
    return { status: 'SUCCEEDED' as const, code: request.code };
  }

  // An attempt already known to have succeeded, on a bill not yet marked paid,
  // is one whose confirmation stopped half way: finish it, without asking the
  // gateway again.
  const result: { status: PaymentStatus; failureReason?: string } =
    intent.status === 'SUCCEEDED' ? { status: 'SUCCEEDED' } : await driverByName(intent.driver).verify(reference);
  if (intent.status !== 'SUCCEEDED') {
    await prisma.paymentIntent.update({
      where: { id: intent.id },
      data: {
        status: result.status,
        failureReason: result.failureReason,
        settledAt: result.status === 'SUCCEEDED' ? new Date() : null,
      },
    });
  }

  if (result.status === 'SUCCEEDED') {
    // Guarded on both sides: whichever of the callback and the return page
    // verifies second sees count 0 and just reads the fact back. A registration
    // fee confirms its registration in the same step, so neither can be true
    // without the other; even one that had lapsed, because the money has come.
    const { count, enrolled } = await prisma.$transaction(async (tx) => {
      const paid = await tx.paymentRequest.updateMany({
        where: { id: request.id, paidAt: null },
        data: { paidAt: new Date() },
      });
      if (paid.count === 0) return { count: 0, enrolled: null };
      const enrollment = await tx.programEnrollment.findUnique({
        where: { paymentRequestId: request.id },
        select: { id: true, userId: true, program: { select: { title: true } } },
      });
      if (enrollment) {
        await tx.programEnrollment.update({
          where: { id: enrollment.id },
          data: { status: 'CONFIRMED', confirmedAt: new Date(), cancelledAt: null },
        });
      }
      return { count: paid.count, enrolled: enrollment };
    });
    if (enrolled) {
      notifySafely(enrolled.userId, {
        type: 'program.confirmed',
        title: 'ثبت‌نام شما قطعی شد',
        body: enrolled.program.title,
        link: '/dashboard/programs',
      });
    }
    if (count === 1) {
      const paid = {
        type: 'payment_request.paid',
        title: 'صورتحساب پرداخت شد',
        body: `${request.title} — ${request.amount.toLocaleString('fa-IR')} تومان`,
        link: enrolled ? '/admin/programs' : deskLink(request.id),
      };
      // Whoever made it, or the whole desk once that account is gone.
      if (request.createdById) notifySafely(request.createdById, paid);
      else notifyStaffSafely('billing', paid);
    }
    await postSettlementForReference(reference);
    return { status: 'SUCCEEDED' as const, code: request.code };
  }

  return { status: result.status, code: request.code };
}
