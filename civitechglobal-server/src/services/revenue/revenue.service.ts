import type { RevenueStream } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../middleware/errorHandler.js';
import { toPage } from '../../utils/page.js';

/**
 * The revenue record.
 *
 * One table, two writers: staff hand-enter what happens off-platform
 * (insurance commissions, software invoices settled by bank transfer), and
 * the payment settlement path posts automatically (see
 * services/payment/settlement.service.ts). The scorecard and the monthly
 * profit report read this table either way, so automation changes nothing
 * about the reports. See business-systems/07-payments-and-ledger.md §3.4.
 */

type Db = Pick<typeof prisma, 'revenueEntry' | 'business' | 'user'>;

export interface RecordRevenueInput {
  stream: RevenueStream;
  /** Positive IRT minor units. */
  amount: bigint;
  businessId?: string;
  userId?: string;
  /** Free-text origin: 'manual', 'payment:<reference>', a tracking code… */
  source: string;
  description?: string;
  /** When the money was earned — may be before the row is entered. */
  occurredAt?: Date;
  createdById?: string;
}

/**
 * Record one piece of revenue. Pass the caller's transaction client to
 * compose (the settlement path creates the entry inside the same transaction
 * as the ledger posting); otherwise the row is written directly.
 */
export async function recordRevenue(input: RecordRevenueInput, tx?: Db) {
  if (typeof input.amount !== 'bigint' || input.amount <= 0n) {
    throw new AppError('مبلغ درآمد باید بیشتر از صفر باشد.', 400);
  }

  const db = tx ?? prisma;
  if (input.businessId) {
    const business = await db.business.findUnique({ where: { id: input.businessId }, select: { id: true } });
    if (!business) throw new AppError('کسب‌وکار پیدا نشد.', 404);
  }
  if (input.userId) {
    const user = await db.user.findFirst({ where: { id: input.userId, deletedAt: null }, select: { id: true } });
    if (!user) throw new AppError('کاربر پیدا نشد.', 404);
  }

  const entry = await db.revenueEntry.create({
    data: {
      stream: input.stream,
      amount: input.amount,
      businessId: input.businessId ?? null,
      userId: input.userId ?? null,
      source: input.source,
      description: input.description ?? null,
      occurredAt: input.occurredAt ?? new Date(),
      createdById: input.createdById ?? null,
    },
    select: { id: true, stream: true, amount: true, occurredAt: true },
  });

  return { ...entry, amount: entry.amount.toString() };
}

export interface ListRevenueQuery {
  page: number;
  pageSize: number;
  stream?: RevenueStream;
  businessId?: string;
  /** ISO dates; `to` is inclusive of the day by convention of the caller. */
  from?: Date;
  to?: Date;
}

/** The staff list: filtered rows, plus the totals a report wants next to them. */
export async function listRevenue(query: ListRevenueQuery) {
  const where = {
    ...(query.stream ? { stream: query.stream } : {}),
    ...(query.businessId ? { businessId: query.businessId } : {}),
    ...(query.from || query.to
      ? { occurredAt: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } }
      : {}),
  };

  const [items, total, sum, byStream] = await Promise.all([
    prisma.revenueEntry.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        id: true,
        stream: true,
        amount: true,
        source: true,
        description: true,
        occurredAt: true,
        createdAt: true,
        business: { select: { id: true, name: true } },
        user: { select: { id: true, firstName: true, lastName: true } },
        createdBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    prisma.revenueEntry.count({ where }),
    prisma.revenueEntry.aggregate({ where, _sum: { amount: true } }),
    prisma.revenueEntry.groupBy({ by: ['stream'], where, _sum: { amount: true } }),
  ]);

  const name = (person: { firstName: string | null; lastName: string | null } | null) =>
    person ? [person.firstName, person.lastName].filter(Boolean).join(' ') : null;

  const page = toPage(
    items.map((item) => ({
      id: item.id,
      stream: item.stream,
      amount: item.amount.toString(),
      source: item.source,
      description: item.description,
      occurredAt: item.occurredAt,
      createdAt: item.createdAt,
      business: item.business,
      userName: name(item.user),
      recordedBy: name(item.createdBy),
    })),
    total,
    query.page,
    query.pageSize,
  );

  return {
    ...page,
    totals: {
      amount: (sum._sum.amount ?? 0n).toString(),
      byStream: byStream.map((row) => ({ stream: row.stream, amount: (row._sum.amount ?? 0n).toString() })),
    },
  };
}
