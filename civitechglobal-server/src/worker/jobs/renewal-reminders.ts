import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { sendSms, smsDateTime } from '../../services/sms/dispatch.js';
import { enqueueSms } from '../queues.js';
import { sendEmailQuietly } from '../email.js';

/**
 * The renewal sweep (W4) — the daily tenant of the scheduled queue.
 *
 * A WON lead carries `policyExpiresAt`; the handoff table in
 * business-systems/06-connecting-the-systems.md §3 promises the customer a
 * reminder 30, 14 and 3 days before it lapses. This sweep finds the policies
 * inside that window, sends whatever reminders the `renewalRemindersSent`
 * counter says are still owed, and moves the counter — so a daily run sends
 * each of the three texts exactly once, even if the worker was down on the
 * day a threshold passed (the missed one goes out late, never twice).
 *
 * The counter belongs to the policy, not the lead: the WON transition resets
 * it (see request.service.updateRequestStatus), so a renewed-and-rewon lead
 * starts its own 30/14/3 cycle.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days before expiry at which the customer hears from us, widest first. */
export const RENEWAL_THRESHOLDS_DAYS = [30, 14, 3] as const;

/**
 * How many of the 30/14/3 marks the policy is already inside.
 *
 * Pure, so the arithmetic the reminders hang off is testable without a
 * database: 20 days out is inside the 30-day mark only (1); 2 days out is
 * inside all three (3). An already-lapsed policy is inside all of them —
 * the query below excludes those, but the function stays total.
 */
export function thresholdsPassed(policyExpiresAt: Date, now: Date): number {
  const daysLeft = (policyExpiresAt.getTime() - now.getTime()) / DAY_MS;
  return RENEWAL_THRESHOLDS_DAYS.filter((threshold) => daysLeft <= threshold).length;
}

/**
 * Queue-first SMS with an in-process fallback — the exact semantics of
 * dispatch.ts's dispatchInBackground, spelled out because the sweep runs
 * inside the worker where sendSmsSafely's fire-and-forget would hide a
 * failure the sweep wants counted.
 */
async function textRenewal(phone: string, expiresAt: Date): Promise<void> {
  const { day, month } = smsDateTime(expiresAt);
  const tokens = { token: day, token2: month };
  if (await enqueueSms('renewal', { phone }, tokens).catch(() => false)) return;
  await sendSms('renewal', { phone }, tokens).catch((error) => {
    logger.error({ err: error }, 'Renewal SMS dispatch crashed');
  });
}

function renewalEmail(productTitle: string | null, expiresAt: Date): { subject: string; text: string } {
  const { day, month } = smsDateTime(expiresAt);
  const what = productTitle ? `بیمهٔ «${productTitle}»` : 'بیمهٔ';
  return {
    subject: 'یادآوری تمدید بیمه',
    text:
      `سلام،\n\n${what} شما روز ${day} ${month} به پایان می‌رسد.\n` +
      'برای تمدید آن با ما تماس بگیرید تا بدون وقفه تحت پوشش بمانید.\n\nرایان تمدن جهان گستر',
  };
}

export interface RenewalSweepResult {
  candidates: number;
  reminded: number;
}

export async function sweepPolicyRenewals(now = new Date()): Promise<RenewalSweepResult> {
  const horizon = new Date(now.getTime() + RENEWAL_THRESHOLDS_DAYS[0] * DAY_MS);

  const candidates = await prisma.insuranceRequest.findMany({
    where: {
      status: 'WON',
      // Live policies inside the widest mark only; a lapsed policy is the
      // sales team's conversation, not an automated text's.
      policyExpiresAt: { gte: now, lte: horizon },
      renewalRemindersSent: { lt: RENEWAL_THRESHOLDS_DAYS.length },
    },
    select: {
      id: true,
      phoneNumber: true,
      email: true,
      policyExpiresAt: true,
      renewalRemindersSent: true,
      product: { select: { title: true } },
    },
  });

  let reminded = 0;
  for (const row of candidates) {
    const expiresAt = row.policyExpiresAt;
    if (!expiresAt) continue;

    const passed = thresholdsPassed(expiresAt, now);
    if (passed <= row.renewalRemindersSent) continue;

    // Claim before sending. The guard on the old counter value means two
    // overlapping sweeps cannot both win; and if the process dies between
    // claim and send, the customer misses one text rather than receiving the
    // same one twice — the failure a renewal reminder can afford.
    const claimed = await prisma.insuranceRequest.updateMany({
      where: { id: row.id, renewalRemindersSent: row.renewalRemindersSent },
      data: { renewalRemindersSent: passed },
    });
    if (claimed.count === 0) continue;

    await textRenewal(row.phoneNumber, expiresAt);
    // Email is the second channel where there is an address to use; the
    // phone number is always there, the email often is not.
    if (row.email) {
      const { subject, text } = renewalEmail(row.product?.title ?? null, expiresAt);
      await sendEmailQuietly({ to: row.email, subject, text });
    }
    reminded += 1;
  }

  logger.info({ candidates: candidates.length, reminded }, 'Insurance renewal sweep');
  return { candidates: candidates.length, reminded };
}
