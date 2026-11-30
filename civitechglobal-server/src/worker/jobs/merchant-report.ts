import type { BusinessEventKind } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { sendEmailQuietly } from '../email.js';

/**
 * The weekly merchant report (W7) — "your shop got X views, Y calls".
 *
 * Runs Monday early Tehran (see worker/index.ts) over the ISO week that just
 * closed. Every business with any activity gets one email to its owner; a
 * business with none gets nothing — an empty report reads as an accusation,
 * and the first email a merchant ever receives must not be one.
 *
 * Email only: there is no approved Kavenegar template for a message like this
 * (templates carry no numbers-by-position that fit), and inventing one is a
 * Kavenegar submission, not a code change. The owner account always has an
 * email; the shop's free-text `Business.email` is not trusted for this.
 */

// The Tehran ISO-week arithmetic moved to utils/iso-week.ts when the W8
// scorecard needed the same weeks; re-exported so existing imports (and the
// tests pinning the week maths) keep working unchanged.
import { lastIsoWeekRange } from '../../utils/iso-week.js';
export { lastIsoWeekRange };

export interface KindCount {
  businessId: string;
  kind: BusinessEventKind;
  count: number;
}

export interface MerchantSummary {
  views: number;
  calls: number;
  messages: number;
  clicks: number;
  orders: number;
  /** Everything above together; zero means "no report worth sending". */
  total: number;
}

/**
 * Folds per-(business, kind) event counts and per-business order counts into
 * one summary per business. Pure, so the numbers a merchant is quoted are
 * testable without a database.
 */
export function summarizeActivity(
  eventCounts: KindCount[],
  orderCounts: Array<{ businessId: string; count: number }>,
): Map<string, MerchantSummary> {
  const summaries = new Map<string, MerchantSummary>();
  const summaryFor = (businessId: string): MerchantSummary => {
    let summary = summaries.get(businessId);
    if (!summary) {
      summary = { views: 0, calls: 0, messages: 0, clicks: 0, orders: 0, total: 0 };
      summaries.set(businessId, summary);
    }
    return summary;
  };

  for (const row of eventCounts) {
    const summary = summaryFor(row.businessId);
    if (row.kind === 'VIEW') summary.views += row.count;
    else if (row.kind === 'CALL') summary.calls += row.count;
    else if (row.kind === 'MESSAGE') summary.messages += row.count;
    else if (row.kind === 'CLICK') summary.clicks += row.count;
    else summary.orders += row.count; // ORDER events, logged like the rest
  }
  for (const row of orderCounts) {
    summaryFor(row.businessId).orders += row.count;
  }
  for (const summary of summaries.values()) {
    summary.total = summary.views + summary.calls + summary.messages + summary.clicks + summary.orders;
  }
  return summaries;
}

export function reportText(businessName: string, summary: MerchantSummary): { subject: string; text: string } {
  const lines = [
    `${summary.views.toLocaleString('en-US')} بازدید از صفحهٔ شما`,
    `${summary.calls.toLocaleString('en-US')} تماس گرفتن`,
    `${summary.messages.toLocaleString('en-US')} پیام`,
    `${summary.clicks.toLocaleString('en-US')} کلیک روی اطلاعات تماس`,
    `${summary.orders.toLocaleString('en-US')} سفارش تازه`,
  ];
  return {
    subject: `گزارش هفتگی «${businessName}»`,
    text:
      `سلام،\n\nدر هفتهٔ گذشته برای «${businessName}» این اتفاق‌ها افتاد:\n\n` +
      lines.join('\n') +
      '\n\nاین گزارش هر دوشنبه برای کسب‌وکارهای فعال ارسال می‌شود.\nرایان تمدن جهان گستر',
  };
}

export interface MerchantReportResult {
  businesses: number;
  emailed: number;
}

export async function sendWeeklyMerchantReports(now = new Date()): Promise<MerchantReportResult> {
  const { start, end } = lastIsoWeekRange(now);
  const window = { gte: start, lt: end };

  const [eventRows, orderRows] = await Promise.all([
    prisma.businessEvent.groupBy({
      by: ['businessId', 'kind'],
      where: { createdAt: window },
      _count: { _all: true },
    }),
    // New orders are already rows of their own; counting them directly beats
    // waiting for somebody to also log an ORDER event beside each one.
    prisma.order.groupBy({
      by: ['businessId'],
      where: { createdAt: window },
      _count: { _all: true },
    }),
  ]);

  const summaries = summarizeActivity(
    eventRows.map((row) => ({ businessId: row.businessId, kind: row.kind, count: row._count._all })),
    orderRows.map((row) => ({ businessId: row.businessId, count: row._count._all })),
  );

  const active = [...summaries.entries()].filter(([, summary]) => summary.total > 0);
  if (active.length === 0) {
    logger.info({ start, end }, 'Weekly merchant report: no activity');
    return { businesses: 0, emailed: 0 };
  }

  const businesses = await prisma.business.findMany({
    where: { id: { in: active.map(([id]) => id) } },
    select: {
      id: true,
      name: true,
      owner: { select: { email: true, deletedAt: true } },
    },
  });

  let emailed = 0;
  for (const business of businesses) {
    if (business.owner.deletedAt || !business.owner.email) continue;
    const summary = summaries.get(business.id);
    if (!summary || summary.total === 0) continue;

    const { subject, text } = reportText(business.name, summary);
    await sendEmailQuietly({ to: business.owner.email, subject, text });
    emailed += 1;
  }

  logger.info({ start, end, businesses: active.length, emailed }, 'Weekly merchant report');
  return { businesses: active.length, emailed };
}
