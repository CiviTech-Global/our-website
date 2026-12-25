import type { Prisma, ProgramKind, ProgramStatus, ProgramEnrollmentStatus } from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { toPage } from '../utils/page.js';
import { IMAGE_EXTENSIONS, removeFile, storeFiles, type IncomingFile } from './attachment.service.js';
import { generateTrackingCode } from './insurance-request.service.js';
import { searchWhere } from './list-search.js';
import { audit } from './marketplace-ops.service.js';
import { notifySafely } from './notifications.service.js';
import { assertPaymentsReady } from './payment/index.js';
import { linkState, payUrl } from './payment/payment-request.service.js';
import { slugify } from './trademaster-common.js';
import type { EnrollInput, ProgramInput, ProgramPatch } from '../validators/programs.schema.js';

/**
 * Courses, internships, projects and workshops the company runs.
 *
 * Staff write them, anybody reads them, and a member registers. A free program
 * confirms on the spot. A paid one opens a bill (PaymentRequest) and the seat
 * is held while that bill can be paid; paying it confirms the registration, in
 * payment-request.service, in the same step that marks the bill paid.
 */

/** How long an unpaid registration keeps its seat. */
const HOLD_HOURS = 24;

const PUBLIC_STATUSES: ProgramStatus[] = ['OPEN', 'CLOSED'];

/** The registrations that occupy a seat right now. */
const seatTaken = (): Prisma.ProgramEnrollmentWhereInput => ({
  OR: [
    { status: 'CONFIRMED' },
    { status: 'PENDING_PAYMENT', paymentRequest: { cancelledAt: null, expiresAt: { gt: new Date() } } },
  ],
});

const CARD_SELECT = {
  id: true,
  slug: true,
  kind: true,
  format: true,
  status: true,
  title: true,
  summary: true,
  instructor: true,
  location: true,
  schedule: true,
  startsAt: true,
  endsAt: true,
  registrationClosesAt: true,
  price: true,
  capacity: true,
  coverStoredName: true,
  updatedAt: true,
} as const satisfies Prisma.ProgramSelect;

type CardRow = Prisma.ProgramGetPayload<{ select: typeof CARD_SELECT }>;

/**
 * The last moment of the closing day. The date arrives as midnight UTC, and
 * "registration until the 5th" means the 5th is still open, in Tehran.
 */
function closesAtEnd(date: Date): Date {
  return new Date(date.getTime() + (24 - 3.5) * 3_600_000);
}

function registrationOpen(program: Pick<CardRow, 'status' | 'registrationClosesAt'>): boolean {
  if (program.status !== 'OPEN') return false;
  return !program.registrationClosesAt || closesAtEnd(program.registrationClosesAt) > new Date();
}

function present({ coverStoredName, ...row }: CardRow, taken: number) {
  const seatsLeft = row.capacity === null ? null : Math.max(0, row.capacity - taken);
  return {
    ...row,
    price: row.price.toString(),
    coverUrl: coverStoredName ? `/programs/cover/${row.id}?v=${row.updatedAt.getTime()}` : null,
    seatsLeft,
    canRegister: registrationOpen(row) && seatsLeft !== 0,
  };
}

async function takenCounts(ids: string[]): Promise<Map<string, number>> {
  const rows = await prisma.programEnrollment.groupBy({
    by: ['programId'],
    where: { programId: { in: ids }, ...seatTaken() },
    _count: { _all: true },
  });
  return new Map(rows.map((row) => [row.programId, row._count._all]));
}

async function listCards(
  where: Prisma.ProgramWhereInput,
  orderBy: Prisma.ProgramOrderByWithRelationInput[],
  query: { page: number; pageSize: number },
) {
  const [rows, total] = await Promise.all([
    prisma.program.findMany({
      where,
      orderBy,
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: CARD_SELECT,
    }),
    prisma.program.count({ where }),
  ]);
  const taken = await takenCounts(rows.map((row) => row.id));
  return { rows, total, taken };
}

// ---------------------------------------------------------------------------
// The public side
// ---------------------------------------------------------------------------

export async function listPublic(query: { kind?: ProgramKind; page: number; pageSize: number }) {
  const { rows, total, taken } = await listCards(
    { status: { in: PUBLIC_STATUSES }, ...(query.kind ? { kind: query.kind } : {}) },
    // Open ones first (the enum's own order), then the nearest start.
    [{ status: 'asc' }, { startsAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
    query,
  );
  return toPage(rows.map((row) => present(row, taken.get(row.id) ?? 0)), total, query.page, query.pageSize);
}

export async function getPublic(slug: string) {
  const row = await prisma.program.findFirst({
    where: { slug, status: { in: PUBLIC_STATUSES } },
    select: { ...CARD_SELECT, description: true },
  });
  if (!row) throw new AppError('این دوره پیدا نشد.', 404);
  const { description, ...card } = row;
  const taken = await takenCounts([row.id]);
  return { ...present(card, taken.get(row.id) ?? 0), description };
}

export async function getCover(id: string, includeHidden = false) {
  const row = await prisma.program.findFirst({
    where: { id, ...(includeHidden ? {} : { status: { in: PUBLIC_STATUSES } }) },
    select: { coverStoredName: true, coverOriginalName: true, coverMimeType: true },
  });
  if (!row?.coverStoredName) throw new AppError('تصویر پیدا نشد.', 404);
  return {
    storedName: row.coverStoredName,
    originalName: row.coverOriginalName ?? 'cover',
    mimeType: row.coverMimeType ?? 'image/webp',
  };
}

// ---------------------------------------------------------------------------
// Registering
// ---------------------------------------------------------------------------

export interface EnrollResult {
  status: ProgramEnrollmentStatus;
  /** The bill to pay, when there is one. */
  payCode: string | null;
}

export async function enroll(userId: string, slug: string, input: EnrollInput, canPayInCrypto = false): Promise<EnrollResult> {
  const found = await prisma.program.findFirst({
    where: { slug, status: { in: PUBLIC_STATUSES } },
    select: { id: true, price: true },
  });
  if (!found) throw new AppError('این دوره پیدا نشد.', 404);
  // Before a seat is held: there is no point holding one nobody can pay for.
  if (found.price > 0n) assertPaymentsReady(canPayInCrypto);

  const result = await prisma.$transaction(async (tx) => {
    // One registration at a time per program, or two people get the last seat.
    await tx.$queryRaw`SELECT id FROM programs WHERE id = ${found.id} FOR UPDATE`;
    const program = await tx.program.findUniqueOrThrow({
      where: { id: found.id },
      select: { id: true, title: true, status: true, registrationClosesAt: true, price: true, capacity: true, createdById: true },
    });
    if (!registrationOpen(program)) throw new AppError('ثبت‌نام این دوره بسته است.', 409);

    const existing = await tx.programEnrollment.findUnique({
      where: { programId_userId: { programId: program.id, userId } },
      select: { id: true, status: true, paymentRequest: { select: { id: true, code: true, paidAt: true, cancelledAt: true, expiresAt: true } } },
    });
    const bill = existing?.paymentRequest ?? null;
    if (existing?.status === 'CONFIRMED') throw new AppError('پیش‌تر در این دوره ثبت‌نام کرده‌اید.', 409);
    // Already registered and still able to pay: the same bill, not another.
    if (existing?.status === 'PENDING_PAYMENT' && bill && linkState(bill) === 'ACTIVE') {
      return { status: existing.status, payCode: bill.code, program, isNew: false };
    }

    if (program.capacity !== null) {
      const taken = await tx.programEnrollment.count({
        where: { programId: program.id, userId: { not: userId }, ...seatTaken() },
      });
      if (taken >= program.capacity) throw new AppError('ظرفیت این دوره تکمیل شده است.', 409);
    }

    const person = { fullName: input.fullName, phone: input.phone, note: input.note || null, price: program.price };
    let payment: { id: string; code: string } | null = null;
    if (program.price > 0n) {
      const terms = {
        title: `ثبت‌نام: ${program.title}`.slice(0, 200),
        amount: program.price,
        customerName: input.fullName,
        customerPhone: input.phone,
        expiresAt: new Date(Date.now() + HOLD_HOURS * 3_600_000),
        cancelledAt: null,
      };
      // The lapsed bill is opened again rather than replaced: an attempt still
      // at the gateway then pays for this registration, not for a dead one.
      payment =
        bill && !bill.paidAt
          ? await tx.paymentRequest.update({ where: { id: bill.id }, data: terms, select: { id: true, code: true } })
          : await tx.paymentRequest.create({
              data: {
                ...terms,
                code: generateTrackingCode(),
                currency: 'IRT',
                revenueStream: 'TRAINING',
                payerUserId: userId,
                createdById: program.createdById,
              },
              select: { id: true, code: true },
            });
    }

    const state = payment
      ? { status: 'PENDING_PAYMENT' as const, confirmedAt: null, cancelledAt: null, paymentRequestId: payment.id }
      : { status: 'CONFIRMED' as const, confirmedAt: new Date(), cancelledAt: null, paymentRequestId: null };
    await tx.programEnrollment.upsert({
      where: { programId_userId: { programId: program.id, userId } },
      create: { programId: program.id, userId, ...person, ...state },
      update: { ...person, ...state },
    });
    return { status: state.status as ProgramEnrollmentStatus, payCode: payment?.code ?? null, program, isNew: true };
  });

  if (result.isNew && result.program.createdById) {
    notifySafely(result.program.createdById, {
      type: 'program.registered',
      title: 'ثبت‌نام تازه',
      body: `${input.fullName} — ${result.program.title}`,
      link: '/admin/programs',
    });
  }
  return { status: result.status, payCode: result.payCode };
}

const BILL_SELECT = { code: true, paidAt: true, cancelledAt: true, expiresAt: true } as const;

/** Pending with a bill that can no longer be paid has given its seat back. */
function presentStatus(status: ProgramEnrollmentStatus, bill: Prisma.PaymentRequestGetPayload<{ select: typeof BILL_SELECT }> | null) {
  const payable = status === 'PENDING_PAYMENT' && bill !== null && linkState(bill) === 'ACTIVE';
  return {
    status,
    lapsed: status === 'PENDING_PAYMENT' && !payable,
    payCode: payable ? bill.code : null,
    payBefore: payable ? bill.expiresAt : null,
    paid: Boolean(bill?.paidAt),
  };
}

export async function listMine(userId: string) {
  const rows = await prisma.programEnrollment.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true,
      status: true,
      price: true,
      createdAt: true,
      paymentRequest: { select: BILL_SELECT },
      program: { select: CARD_SELECT },
    },
  });
  return rows.map(({ program, paymentRequest, price, status, ...row }) => {
    const { coverStoredName: _cover, price: _price, ...card } = program;
    return { ...row, price: price.toString(), ...presentStatus(status, paymentRequest), program: card };
  });
}

/** A member leaving before paying. After paying it is the desk's to settle. */
export async function cancelMine(userId: string, id: string): Promise<void> {
  const row = await prisma.programEnrollment.findFirst({ where: { id, userId }, select: { id: true, status: true, price: true } });
  if (!row) throw new AppError('ثبت‌نام پیدا نشد.', 404);
  if (row.status === 'CONFIRMED' && row.price > 0n) {
    throw new AppError('برای لغو ثبت‌نام پرداخت‌شده با ما تماس بگیرید.', 409);
  }
  await setStatus(row.id, row.status, 'CANCELLED');
}

/** Moves a registration, and its unpaid bill with it. Guarded on what was read. */
async function setStatus(id: string, from: ProgramEnrollmentStatus, to: 'CONFIRMED' | 'CANCELLED') {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.programEnrollment.updateMany({
      where: { id, status: from },
      data: to === 'CONFIRMED' ? { status: to, confirmedAt: new Date(), cancelledAt: null } : { status: to, cancelledAt: new Date() },
    });
    if (count === 0) throw new AppError('وضعیت این ثبت‌نام هم‌زمان تغییر کرده است. دوباره تلاش کنید.', 409);
    // Confirmed by hand or cancelled, nobody should still be able to pay it.
    await tx.paymentRequest.updateMany({
      where: { enrollment: { id }, paidAt: null },
      data: { cancelledAt: new Date() },
    });
  });
}

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

export async function listAll(query: { search?: string; kind?: ProgramKind; status?: ProgramStatus; page: number; pageSize: number }) {
  const { rows, total, taken } = await listCards(
    {
      ...searchWhere(query.search, ['title', 'instructor']),
      ...(query.kind ? { kind: query.kind } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    [{ createdAt: 'desc' }],
    query,
  );
  const extra = new Map(
    (
      await prisma.program.findMany({
        where: { id: { in: rows.map((row) => row.id) } },
        select: { id: true, description: true, _count: { select: { enrollments: true } } },
      })
    ).map((row) => [row.id, row]),
  );
  return toPage(
    rows.map((row) => ({
      ...present(row, taken.get(row.id) ?? 0),
      description: extra.get(row.id)?.description ?? null,
      seatsTaken: taken.get(row.id) ?? 0,
      enrollmentCount: extra.get(row.id)?._count.enrollments ?? 0,
    })),
    total,
    query.page,
    query.pageSize,
  );
}

async function freeSlug(title: string): Promise<string> {
  const base = slugify(title) || 'program';
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    if (!(await prisma.program.findUnique({ where: { slug: candidate }, select: { id: true } }))) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

async function storeCover(file: IncomingFile | null) {
  const stored = file ? (await storeFiles([file], IMAGE_EXTENSIONS))[0] : undefined;
  return stored
    ? { coverStoredName: stored.storedName, coverOriginalName: stored.originalName, coverMimeType: stored.mimeType }
    : null;
}

export async function createProgram(staffId: string, input: ProgramInput, file: IncomingFile | null) {
  const cover = await storeCover(file);
  try {
    return await prisma.program.create({
      data: { ...input, ...cover, slug: await freeSlug(input.title), createdById: staffId },
      select: { id: true, slug: true },
    });
  } catch (error) {
    if (cover) await removeFile(cover.coverStoredName);
    throw error;
  }
}

/** The address stays as it was: people already have it. */
export async function updateProgram(id: string, input: ProgramPatch, file: IncomingFile | null) {
  const existing = await prisma.program.findUnique({ where: { id }, select: { coverStoredName: true } });
  if (!existing) throw new AppError('این دوره پیدا نشد.', 404);
  const cover = await storeCover(file);
  try {
    const saved = await prisma.program.update({ where: { id }, data: { ...input, ...cover }, select: { id: true, slug: true } });
    if (cover && existing.coverStoredName) await removeFile(existing.coverStoredName);
    return saved;
  } catch (error) {
    if (cover) await removeFile(cover.coverStoredName);
    throw error;
  }
}

export async function removeProgram(id: string): Promise<void> {
  const row = await prisma.program.findUnique({
    where: { id },
    select: { coverStoredName: true, _count: { select: { enrollments: true } } },
  });
  if (!row) throw new AppError('این دوره پیدا نشد.', 404);
  if (row._count.enrollments > 0) {
    throw new AppError('این دوره ثبت‌نام دارد و حذف نمی‌شود؛ آن را بایگانی کنید.', 409);
  }
  await prisma.program.delete({ where: { id } });
  if (row.coverStoredName) await removeFile(row.coverStoredName);
}

export async function listEnrollments(
  programId: string,
  query: { search?: string; status?: ProgramEnrollmentStatus; page: number; pageSize: number },
) {
  const where: Prisma.ProgramEnrollmentWhereInput = {
    programId,
    ...searchWhere(query.search, ['fullName', 'phone', ['user', 'email']]),
    ...(query.status ? { status: query.status } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.programEnrollment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        fullName: true,
        phone: true,
        note: true,
        price: true,
        status: true,
        createdAt: true,
        user: { select: { email: true } },
        paymentRequest: { select: BILL_SELECT },
      },
    }),
    prisma.programEnrollment.count({ where }),
  ]);
  return toPage(
    rows.map(({ user, paymentRequest, price, status, ...row }) => ({
      ...row,
      email: user.email,
      price: price.toString(),
      ...presentStatus(status, paymentRequest),
      payUrl: paymentRequest ? payUrl(paymentRequest.code) : null,
    })),
    total,
    query.page,
    query.pageSize,
  );
}

/**
 * The desk confirming a registration paid some other way, or cancelling one.
 * Cancelling returns no money: that is arranged outside the site.
 */
export async function decideEnrollment(staffId: string, id: string, to: 'CONFIRMED' | 'CANCELLED') {
  const row = await prisma.programEnrollment.findUnique({
    where: { id },
    select: { id: true, status: true, userId: true, program: { select: { title: true } } },
  });
  if (!row) throw new AppError('ثبت‌نام پیدا نشد.', 404);
  if (row.status === to) return;
  await setStatus(id, row.status, to);
  await audit(staffId, {
    action: to === 'CONFIRMED' ? 'enrollment.confirmed' : 'enrollment.cancelled',
    targetType: 'enrollment',
    targetId: id,
    meta: { from: row.status },
  });
  notifySafely(row.userId, {
    type: to === 'CONFIRMED' ? 'program.confirmed' : 'program.cancelled',
    title: to === 'CONFIRMED' ? 'ثبت‌نام شما قطعی شد' : 'ثبت‌نام شما لغو شد',
    body: row.program.title,
    link: '/dashboard/programs',
  });
}
