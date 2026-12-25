import type { PaymentStatus, PlanSubject, PlanTier, Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../middleware/errorHandler.js';
import { generateTrackingCode } from '../insurance-request.service.js';
import { driverByName, driverFor, type PayMethod } from '../payment/index.js';
import { notifySafely } from '../notifications.service.js';
import { postSettlementForReference } from '../payment/settlement.service.js';
import {
  PERIOD_DISCOUNT_PERCENT,
  PLAN_CATALOG,
  type FeatureKey,
  type PlanSubjectKey,
} from '../../catalog/plan-catalog.js';
import { pricedLevel } from './catalog.service.js';
import { MONTH_MS, billingEnforced, entitlementFor, usedCount, type Holder } from './quota.service.js';
import { countLive, isStockFeature } from './stock-counters.js';

/**
 * Buying a tier, or a custom mix of levels, for a number of prepaid months.
 *
 * The flow mirrors order payments: checkout creates the subscription as
 * PENDING_PAYMENT and a payment intent, the buyer goes to the gateway, and only
 * a server-side verify activates it. Activation is a guarded transition, so a
 * refreshed return page or a second confirm cannot extend anything twice.
 *
 * Which gateway takes the money is the deployment's setting: see services/payment.
 */

export interface PlanSelection {
  subject: PlanSubjectKey;
  months: number;
  /** A whole tier... */
  tier?: Exclude<PlanTier, 'FREE'>;
  /** ...or a custom mix: one level per feature. Features left out stay free. */
  items?: Array<{ featureKey: string; tier: PlanTier }>;
}

export interface Quote {
  subject: PlanSubject;
  tier: PlanTier | null;
  months: number;
  discountPercent: number;
  items: Array<{
    featureKey: FeatureKey;
    tier: PlanTier;
    kind: string;
    limit: number | null;
    liveDays: number | null;
    monthlyPrice: bigint;
  }>;
  monthlyTotal: bigint;
  total: bigint;
}

function featuresOf(subject: PlanSubjectKey): FeatureKey[] {
  return PLAN_CATALOG.filter((feature) => feature.subject === subject).map((feature) => feature.key);
}

export async function quote(selection: PlanSelection, options: { requirePrice?: boolean } = {}): Promise<Quote> {
  const requirePrice = options.requirePrice ?? true;
  const discountPercent = PERIOD_DISCOUNT_PERCENT[selection.months];
  if (discountPercent === undefined) {
    throw new AppError('مدت اشتراک باید ۱، ۳، ۶ یا ۱۲ ماه باشد.', 400);
  }
  const allowed = featuresOf(selection.subject);

  let wanted: Array<{ featureKey: FeatureKey; tier: PlanTier }>;
  if (selection.tier) {
    wanted = allowed.map((featureKey) => ({ featureKey, tier: selection.tier! }));
  } else if (selection.items?.length) {
    const seen = new Set<string>();
    wanted = [];
    for (const item of selection.items) {
      if (!(allowed as string[]).includes(item.featureKey)) {
        throw new AppError(`«${item.featureKey}» جزو پلن‌های این بخش نیست.`, 400);
      }
      if (seen.has(item.featureKey)) throw new AppError('هر ویژگی فقط یک بار انتخاب می‌شود.', 400);
      seen.add(item.featureKey);
      // A free level bought is nothing bought; leave it out.
      if (item.tier !== 'FREE') wanted.push({ featureKey: item.featureKey as FeatureKey, tier: item.tier });
    }
  } else {
    throw new AppError('یک پلن یا دست‌کم یک مورد را انتخاب کنید.', 400);
  }
  if (wanted.length === 0) throw new AppError('دست‌کم یک مورد غیررایگان انتخاب کنید.', 400);

  const items: Quote['items'] = [];
  for (const { featureKey, tier } of wanted) {
    const level = await pricedLevel(featureKey, tier, requirePrice);
    items.push({
      featureKey,
      tier,
      kind: level.kind,
      limit: level.limit,
      liveDays: level.liveDays,
      monthlyPrice: level.priceIrt ?? 0n,
    });
  }

  const monthlyTotal = items.reduce((sum, item) => sum + item.monthlyPrice, 0n);
  // Whole Toman, rounded down in the buyer's favour.
  const total = (monthlyTotal * BigInt(selection.months) * BigInt(100 - discountPercent)) / 100n;

  return {
    subject: selection.subject,
    tier: selection.tier ?? null,
    months: selection.months,
    discountPercent,
    items,
    monthlyTotal,
    total,
  };
}

/** The holder a user may buy for, or a refusal. */
async function resolveHolder(userId: string, subject: PlanSubjectKey): Promise<Holder> {
  if (subject === 'USER' || subject === 'BUSINESS') return { subject, userId };
  const company = await prisma.company.findUnique({ where: { ownerId: userId }, select: { id: true } });
  if (!company) throw new AppError('این حساب صفحهٔ شرکت ندارد.', 404);
  return { subject: 'COMPANY', companyId: company.id };
}

function holderData(holder: Holder) {
  return holder.subject === 'COMPANY'
    ? { subject: 'COMPANY' as const, companyId: holder.companyId }
    : { subject: holder.subject, userId: holder.userId };
}

function itemRows(q: Quote): Prisma.PlanSubscriptionItemCreateWithoutSubscriptionInput[] {
  return q.items.map((item) => ({
    featureKey: item.featureKey,
    tier: item.tier,
    kind: item.kind as never,
    limit: item.limit,
    liveDays: item.liveDays,
    monthlyPrice: item.monthlyPrice,
  }));
}

export async function checkout(userId: string, selection: PlanSelection, returnUrl: string, method: PayMethod = 'card') {
  const holder = await resolveHolder(userId, selection.subject);
  const q = await quote(selection);

  const subscription = await prisma.planSubscription.create({
    data: {
      code: generateTrackingCode(),
      ...holderData(holder),
      status: 'PENDING_PAYMENT',
      source: 'PURCHASE',
      tier: q.tier,
      months: q.months,
      total: q.total,
      currency: 'IRT',
      items: { create: itemRows(q) },
    },
    select: { id: true, code: true },
  });

  const driver = driverFor(method);
  const started = await driver.start({
    orderCode: subscription.code,
    amount: q.total,
    currency: 'IRT',
    returnUrl,
    description: `اشتراک ${subscription.code}`,
  });

  await prisma.paymentIntent.create({
    data: {
      purpose: 'SUBSCRIPTION',
      subscriptionId: subscription.id,
      payerUserId: userId,
      driver: driver.name,
      status: started.status,
      amount: q.total,
      currency: 'IRT',
      reference: started.reference,
      redirectUrl: started.redirectUrl,
      // Where the gateway callback sends the buyer afterwards, so the
      // callback can recover it without trusting the query string.
      buyerReturnUrl: returnUrl,
    },
  });

  return {
    subscriptionId: subscription.id,
    code: subscription.code,
    total: q.total.toString(),
    redirectUrl: started.redirectUrl,
    reference: started.reference,
  };
}

/**
 * Starts the paid period now. Guarded: only a plan that has never run moves.
 * That includes one cancelled because an earlier answer said "not paid": when
 * the gateway later says the money did arrive, the member gets what they
 * bought. A plan that ran and was cancelled has a start date and stays put.
 */
async function activate(subscriptionId: string, months: number, now = new Date()) {
  const { count } = await prisma.planSubscription.updateMany({
    where: { id: subscriptionId, status: { in: ['PENDING_PAYMENT', 'CANCELLED'] }, startsAt: null },
    data: {
      status: 'ACTIVE',
      startsAt: now,
      endsAt: new Date(now.getTime() + months * MONTH_MS),
    },
  });
  return count === 1;
}

/**
 * Ask the gateway whether the money arrived, and activate on success.
 * Scoped to the payer; safe to call repeatedly.
 */
export async function confirmPayment(reference: string, payerUserId: string) {
  const intent = await prisma.paymentIntent.findFirst({
    where: { reference, purpose: 'SUBSCRIPTION', payerUserId },
    select: {
      id: true,
      driver: true,
      status: true,
      subscription: { select: { id: true, code: true, months: true, status: true } },
    },
  });
  if (!intent?.subscription) throw new AppError('این پرداخت پیدا نشد.', 404);

  // An attempt already known to have succeeded is not asked about again, but
  // the steps after it still run: each is a no-op once done, and that is what
  // finishes a confirmation that stopped between the money and the plan.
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
    await postSettlementForReference(reference);
  }

  if (result.status === 'SUCCEEDED' && (await activate(intent.subscription.id, intent.subscription.months))) {
    notifySafely(payerUserId, {
      type: 'billing.activated',
      title: 'اشتراک فعال شد',
      body: `اشتراک ${intent.subscription.code} فعال شد.`,
      link: '/dashboard/billing',
    });
  }
  if (result.status === 'FAILED') {
    await prisma.planSubscription.updateMany({
      where: { id: intent.subscription.id, status: 'PENDING_PAYMENT' },
      data: { status: 'CANCELLED' },
    });
  }

  return { status: result.status, subscriptionId: intent.subscription.id, code: intent.subscription.code };
}

/**
 * Staff grant: a founding member, a compensation, an account the desk opened.
 * Active at once, at no charge, and recorded with who gave it.
 */
export async function grant(
  staffId: string,
  input: PlanSelection & { userId?: string; companyId?: string; note?: string },
) {
  let holder: Holder;
  if (input.subject === 'COMPANY') {
    if (!input.companyId) throw new AppError('شرکت را مشخص کنید.', 400);
    const company = await prisma.company.findUnique({ where: { id: input.companyId }, select: { id: true } });
    if (!company) throw new AppError('این شرکت پیدا نشد.', 404);
    holder = { subject: 'COMPANY', companyId: company.id };
  } else {
    if (!input.userId) throw new AppError('کاربر را مشخص کنید.', 400);
    const user = await prisma.user.findFirst({ where: { id: input.userId, deletedAt: null }, select: { id: true } });
    if (!user) throw new AppError('این کاربر پیدا نشد.', 404);
    holder = { subject: input.subject, userId: user.id };
  }

  // A grant is free, so an unpriced level can be given.
  const q = await quote(input, { requirePrice: false });
  // A renewal: the same whole tier granted again while one is still running
  // starts when that one ends, so six months and six more make twelve rather
  // than overlapping. A different tier or a custom mix starts at once.
  const running = q.tier
    ? await prisma.planSubscription.findFirst({
        where: { ...holderData(holder), status: 'ACTIVE', tier: q.tier, endsAt: { gt: new Date() } },
        orderBy: { endsAt: 'desc' },
        select: { endsAt: true },
      })
    : null;
  const now = running?.endsAt ?? new Date();
  const created = await prisma.planSubscription.create({
    data: {
      code: generateTrackingCode(),
      ...holderData(holder),
      status: 'ACTIVE',
      source: 'STAFF_GRANT',
      tier: q.tier,
      months: q.months,
      startsAt: now,
      endsAt: new Date(now.getTime() + q.months * MONTH_MS),
      total: 0n,
      grantedById: staffId,
      note: input.note?.trim() || null,
      items: { create: itemRows(q) },
    },
    select: { id: true, code: true, status: true, startsAt: true, endsAt: true },
  });
  const recipient = holder.subject === 'COMPANY' ? await companyOwner(holder.companyId) : holder.userId;
  if (recipient) {
    notifySafely(recipient, {
      type: 'billing.granted',
      title: 'یک پلن به شما اعطا شد',
      body: running
        ? `پلن ${created.code} از طرف پشتیبانی برای ${q.months} ماه تمدید شد و پس از پایان پلن فعلی آغاز می‌شود.`
        : `پلن ${created.code} از طرف پشتیبانی برای ${q.months} ماه فعال شد.`,
      link: '/dashboard/billing',
    });
  }
  return created;
}

async function companyOwner(companyId: string): Promise<string | null> {
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { ownerId: true } });
  return company?.ownerId ?? null;
}

export async function cancelForStaff(subscriptionId: string) {
  const row = await prisma.planSubscription.findUnique({
    where: { id: subscriptionId },
    select: { status: true, code: true, userId: true, companyId: true },
  });
  if (!row) throw new AppError('این اشتراک پیدا نشد.', 404);
  if (row.status === 'CANCELLED') return { id: subscriptionId, status: row.status };
  const cancelled = await prisma.planSubscription.update({
    where: { id: subscriptionId },
    data: { status: 'CANCELLED' },
    select: { id: true, status: true },
  });
  const recipient = row.userId ?? (row.companyId ? await companyOwner(row.companyId) : null);
  if (recipient) {
    notifySafely(recipient, {
      type: 'billing.cancelled',
      title: 'اشتراک شما لغو شد',
      body: `اشتراک ${row.code} از طرف پشتیبانی لغو شد. برای پیگیری با پشتیبانی تماس بگیرید.`,
      link: '/dashboard/billing',
    });
  }
  return cancelled;
}

/** Marks lapsed subscriptions EXPIRED. Cosmetic: entitlements already ignore them. */
export async function expireLapsed(now = new Date()) {
  const { count } = await prisma.planSubscription.updateMany({
    where: { status: 'ACTIVE', endsAt: { lte: now } },
    data: { status: 'EXPIRED' },
  });
  return count;
}

const subscriptionSelect = {
  id: true,
  code: true,
  subject: true,
  status: true,
  source: true,
  tier: true,
  months: true,
  startsAt: true,
  endsAt: true,
  total: true,
  currency: true,
  createdAt: true,
  items: { select: { featureKey: true, tier: true, kind: true, limit: true, liveDays: true, monthlyPrice: true } },
} satisfies Prisma.PlanSubscriptionSelect;

function serialize<T extends { total: bigint; items: Array<{ monthlyPrice: bigint }> }>(row: T) {
  return {
    ...row,
    total: row.total.toString(),
    items: row.items.map((item) => ({ ...item, monthlyPrice: item.monthlyPrice.toString() })),
  };
}

/** Per-feature limit and current use, for one holder. */
async function usageFor(holder: Holder, now: Date) {
  const features = PLAN_CATALOG.filter((feature) => feature.subject === holder.subject);
  return Promise.all(
    features.map(async (feature) => {
      const entitlement = await entitlementFor(holder, feature.key, now);
      const used =
        isStockFeature(feature.key) && holder.subject !== 'COMPANY'
          ? await countLive(feature.key, holder.userId)
          : await usedCount(holder, feature.key, entitlement.kind, now);
      return {
        featureKey: feature.key,
        name: feature.name,
        nameEn: feature.nameEn,
        tier: entitlement.tier,
        kind: entitlement.kind,
        limit: entitlement.limit,
        liveDays: entitlement.liveDays,
        used,
      };
    }),
  );
}

/**
 * Everything the billing page shows: for each plan this account can hold,
 * what is in force, how much of it is used, and the subscription history.
 */
export async function getOwnBilling(userId: string) {
  const now = new Date();
  await expireLapsed(now);

  const company = await prisma.company.findUnique({ where: { ownerId: userId }, select: { id: true, name: true } });
  const holders: Holder[] = [
    { subject: 'USER', userId },
    { subject: 'BUSINESS', userId },
    ...(company ? [{ subject: 'COMPANY' as const, companyId: company.id }] : []),
  ];

  const subscriptions = await prisma.planSubscription.findMany({
    where: { OR: [{ userId }, ...(company ? [{ companyId: company.id }] : [])], status: { not: 'PENDING_PAYMENT' } },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: subscriptionSelect,
  });

  return {
    enforced: billingEnforced(),
    company,
    plans: await Promise.all(
      holders.map(async (holder) => ({
        subject: holder.subject,
        usage: await usageFor(holder, now),
        active: subscriptions
          .filter((s) => s.subject === holder.subject && s.status === 'ACTIVE')
          .map(serialize),
      })),
    ),
    history: subscriptions.map(serialize),
  };
}

export async function getOwnPayment(userId: string, subscriptionId: string) {
  const row = await prisma.planSubscription.findFirst({
    where: { id: subscriptionId, OR: [{ userId }, { company: { ownerId: userId } }] },
    select: subscriptionSelect,
  });
  if (!row) throw new AppError('این اشتراک پیدا نشد.', 404);
  return serialize(row);
}

const TIER_ORDER: Record<PlanTier, number> = { FREE: 0, PRO: 1, PREMIUM: 2, VIP: 3 };

/**
 * Who a grant can go to, found by what staff actually know about them: a
 * name, email, username, phone number, or a company's name or national ID.
 * Each match carries what it holds now, so staff see a renewal as a renewal.
 */
export async function searchHolders(subject: PlanSubjectKey, search: string) {
  const term = search.trim();
  if (term.length < 2) return [];
  const digits = term.replace(/[^0-9]/g, '');
  const now = new Date();
  const active = {
    where: { subject: subject as PlanSubject, status: 'ACTIVE' as const, endsAt: { gt: now } },
    orderBy: { endsAt: 'desc' as const },
    select: { code: true, tier: true, startsAt: true, endsAt: true },
  };
  const summarize = (subs: { code: string; tier: PlanTier | null; startsAt: Date | null; endsAt: Date | null }[]) => {
    const live = subs.filter((sub) => sub.startsAt && sub.startsAt <= now);
    const best = live.reduce<PlanTier | null>(
      (top, sub) => (sub.tier && (!top || TIER_ORDER[sub.tier] > TIER_ORDER[top]) ? sub.tier : top),
      null,
    );
    return {
      currentTier: best ?? (live.length ? 'CUSTOM' : 'FREE'),
      activeUntil: subs[0]?.endsAt ?? null,
      subscriptions: subs.map((sub) => ({ ...sub, tier: sub.tier ?? 'CUSTOM' })),
    };
  };

  if (subject === 'COMPANY') {
    const rows = await prisma.company.findMany({
      where: {
        OR: [
          { id: term },
          { name: { contains: term, mode: 'insensitive' } },
          { slug: { contains: term, mode: 'insensitive' } },
          ...(digits.length >= 4 ? [{ nationalId: { contains: digits } }] : []),
          { owner: { email: { contains: term, mode: 'insensitive' } } },
        ],
      },
      orderBy: { name: 'asc' },
      take: 10,
      select: {
        id: true,
        name: true,
        nationalId: true,
        owner: { select: { email: true, username: true } },
        planSubscriptions: active,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      label: row.name,
      detail: [row.nationalId, row.owner.email, row.owner.username && `@${row.owner.username}`].filter(Boolean).join(' · '),
      ...summarize(row.planSubscriptions),
    }));
  }

  // Phones are stored in more than one shape; the last ten digits match all of them.
  const phoneTail = digits.length >= 4 ? digits.replace(/^(0098|98|0)/, '') : '';
  const rows = await prisma.user.findMany({
    where: {
      deletedAt: null,
      OR: [
        { id: term },
        { email: { contains: term, mode: 'insensitive' } },
        { username: { contains: term.replace(/^@/, ''), mode: 'insensitive' } },
        { firstName: { contains: term, mode: 'insensitive' } },
        { lastName: { contains: term, mode: 'insensitive' } },
        ...(phoneTail ? [{ phone: { contains: phoneTail } }] : []),
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 10,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      username: true,
      company: { select: { name: true } },
      planSubscriptions: active,
    },
  });
  return rows.map((row) => ({
    id: row.id,
    label: `${row.firstName} ${row.lastName}`.trim() || row.email || row.id,
    detail: [row.email, row.username && `@${row.username}`, row.company?.name].filter(Boolean).join(' · '),
    ...summarize(row.planSubscriptions),
  }));
}

export async function listForStaff(query: { page: number; pageSize: number; status?: string; search?: string }) {
  const term = query.search?.trim();
  const where: Prisma.PlanSubscriptionWhereInput = {
    ...(query.status ? { status: query.status as never } : {}),
    ...(term
      ? {
          OR: [
            { code: { contains: term, mode: 'insensitive' } },
            { user: { email: { contains: term, mode: 'insensitive' } } },
            { user: { lastName: { contains: term, mode: 'insensitive' } } },
            { company: { name: { contains: term, mode: 'insensitive' } } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.planSubscription.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      select: {
        ...subscriptionSelect,
        note: true,
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
        company: { select: { id: true, name: true } },
      },
    }),
    prisma.planSubscription.count({ where }),
  ]);
  return { items: rows.map(serialize), total, page: query.page, pageSize: query.pageSize };
}
