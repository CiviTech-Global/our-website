import { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { createQueueConnection } from '../config/queue.js';
import type { EmailMessage } from '../services/email/index.js';
import type { SmsTarget } from '../services/sms/dispatch.js';
import type { SmsKind, SmsTokens } from '../services/sms/templates.js';

/**
 * The queue catalogue and the only way anything enqueues.
 *
 * Three queues, split by what a delay costs:
 *   - `mail`      — email sends, off the request path (password reset, …);
 *   - `sms`       — member/visitor texts (never OTP codes: a code the form
 *                   cannot confirm must fail the form, so codes stay awaited
 *                   in-request);
 *   - `scheduled` — repeating housekeeping (stale-payment sweep now; renewal
 *                   reminders, scorecard snapshots later).
 *
 * Every enqueue helper returns a boolean rather than throwing: true means the
 * job is on the queue, false means "queue off or unreachable — send it
 * yourself". That is what lets each call site keep its old synchronous path
 * as the fallback without the request ever failing over a queue outage.
 *
 * Queues are created lazily so importing this module (which the API's request
 * path does) never opens a Redis connection until something actually enqueues.
 */

export const MAIL_QUEUE = 'mail';
export const SMS_QUEUE = 'sms';
export const SCHEDULED_QUEUE = 'scheduled';

/** The repeating sweep on the scheduled queue; see worker/jobs/stale-payments.ts. */
export const STALE_PAYMENT_JOB = 'stale-payment-reverify';
export const STALE_PAYMENT_INTERVAL_MS = 15 * 60 * 1000;

/** Daily W4 sweep: 30/14/3-day renewal reminders for WON policies. */
export const CRYPTO_TRANSFER_JOB = 'crypto-transfer-watch';
export const CRYPTO_TRANSFER_INTERVAL_MS = 60 * 1000;

export const RENEWAL_REMINDER_JOB = 'insurance-renewal-reminders';
export const RENEWAL_REMINDER_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Weekly W7 job: the "your shop got X views, Y calls" email to each merchant. */
export const MERCHANT_REPORT_JOB = 'weekly-merchant-report';
/** Monday 06:00 in Tehran — before the working week, after the week closed. */
export const MERCHANT_REPORT_CRON = '0 6 * * 1';
export const MERCHANT_REPORT_TZ = 'Asia/Tehran';

/** Weekly W8 job: freeze last week's scorecard numbers into ScorecardSnapshot. */
export const SCORECARD_SNAPSHOT_JOB = 'weekly-scorecard-snapshot';
/** Monday 00:05 in Tehran — the week closed five minutes earlier. */
export const SCORECARD_SNAPSHOT_CRON = '5 0 * * 1';
export const SCORECARD_SNAPSHOT_TZ = 'Asia/Tehran';

export interface SmsJobData {
  kind: SmsKind;
  target: SmsTarget;
  tokens: SmsTokens;
}

const DEFAULT_JOB_OPTIONS = {
  // Transient provider failures deserve another go; a poisoned job must not
  // loop forever, and a finished one must not fill Redis.
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 5_000 },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 500 },
};

/** BullMQ does not close a connection it was handed, so we track and quit our own. */
const open = new Map<string, { queue: Queue; connection: Redis }>();

export function getQueue(name: string): Queue {
  let entry = open.get(name);
  if (!entry) {
    const connection = createQueueConnection();
    entry = {
      queue: new Queue(name, { connection, defaultJobOptions: DEFAULT_JOB_OPTIONS }),
      connection,
    };
    open.set(name, entry);
  }
  return entry.queue;
}

async function enqueue<T>(queueName: string, jobName: string, data: T): Promise<boolean> {
  if (!env.QUEUE_ENABLED) return false;
  try {
    await getQueue(queueName).add(jobName, data);
    return true;
  } catch (error) {
    // False, not a throw: a queue outage must degrade to the in-request send,
    // never fail the request that wanted the message out.
    logger.error(
      { err: error, queue: queueName, job: jobName },
      'Could not enqueue job; caller falls back to a direct send',
    );
    return false;
  }
}

/** Queues an email for the worker. False means: not queued, send it in-request. */
export function enqueueEmail(message: EmailMessage): Promise<boolean> {
  return enqueue(MAIL_QUEUE, 'send', message);
}

/** Queues a non-OTP text for the worker. False means: send it in-process. */
export function enqueueSms(kind: SmsKind, target: SmsTarget, tokens: SmsTokens): Promise<boolean> {
  return enqueue<SmsJobData>(SMS_QUEUE, 'send', { kind, target, tokens });
}

/** Closes every queue this process opened, and the connections behind them. */
export async function closeQueues(): Promise<void> {
  const entries = [...open.values()];
  open.clear();
  await Promise.allSettled(
    entries.map(async ({ queue, connection }) => {
      await queue.close();
      await connection.quit();
    }),
  );
}
