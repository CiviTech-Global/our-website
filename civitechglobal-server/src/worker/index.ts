import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { initSentry } from '../config/sentry.js';
import { connectPrisma, disconnectPrisma } from '../config/database.js';
import { createQueueConnection } from '../config/queue.js';
import { emailProvider, type EmailMessage } from '../services/email/index.js';
import { sendSms } from '../services/sms/dispatch.js';
import {
  MAIL_QUEUE,
  SMS_QUEUE,
  SCHEDULED_QUEUE,
  STALE_PAYMENT_JOB,
  STALE_PAYMENT_INTERVAL_MS,
  CRYPTO_TRANSFER_JOB,
  CRYPTO_TRANSFER_INTERVAL_MS,
  RENEWAL_REMINDER_JOB,
  RENEWAL_REMINDER_INTERVAL_MS,
  MERCHANT_REPORT_JOB,
  MERCHANT_REPORT_CRON,
  MERCHANT_REPORT_TZ,
  SCORECARD_SNAPSHOT_JOB,
  SCORECARD_SNAPSHOT_CRON,
  SCORECARD_SNAPSHOT_TZ,
  closeQueues,
  getQueue,
  type SmsJobData,
} from './queues.js';
import { sweepStalePendingPayments } from './jobs/stale-payments.js';
import { sweepCryptoTransfers } from './jobs/crypto-transfers.js';
import { sweepPolicyRenewals } from './jobs/renewal-reminders.js';
import { sendWeeklyMerchantReports } from './jobs/merchant-report.js';
import { takeWeeklyScorecardSnapshot } from './jobs/scorecard-snapshot.js';

/**
 * The background worker process (W3) — the other half of worker/queues.ts.
 *
 * The API enqueues; this process sends. Email and member SMS leave the
 * request path and land here, where a slow or flaky provider costs a retry
 * instead of a stalled response. The scheduled queue carries the repeating
 * housekeeping jobs (the stale-payment sweep today).
 *
 * Processors deliberately call the SAME provider modules the in-request path
 * uses (services/email, services/sms/dispatch) — the daily cap, the template
 * checks and the SmsMessage log row are identical whichever side of the queue
 * a text leaves from.
 */

initSentry(env.SENTRY_DSN || undefined, env.NODE_ENV);

function handleFatalError(label: string, err: unknown): void {
  logger.error({ err }, `${label} received`);
  setTimeout(() => process.exit(1), 1000).unref();
}

process.on('uncaughtException', (err) => handleFatalError('Uncaught exception', err));
process.on('unhandledRejection', (reason) => handleFatalError('Unhandled rejection', reason));

/** One connection per worker, tracked so shutdown can quit what BullMQ will not. */
const connections: Array<{ quit: () => Promise<unknown> }> = [];

function workerConnection() {
  const connection = createQueueConnection();
  connections.push(connection);
  return connection;
}

const workers: Worker[] = [
  new Worker<EmailMessage>(
    MAIL_QUEUE,
    async (job) => {
      await emailProvider().send(job.data);
      // Not the recipient: the log line exists to prove flow, not to copy the
      // address book into the log aggregator.
      logger.info({ jobId: job.id, attemptsMade: job.attemptsMade }, 'Queued email sent');
    },
    { connection: workerConnection(), concurrency: 5 },
  ),

  new Worker<SmsJobData>(
    SMS_QUEUE,
    async (job) => {
      const outcome = await sendSms(job.data.kind, job.data.target, job.data.tokens);
      if (outcome.status === 'FAILED') {
        // Hand the retry to BullMQ's backoff. sendSms has already written the
        // FAILED row and returned the day's allowance, so every attempt stays
        // visible in the SMS log exactly as an in-request failure would be.
        throw new Error(outcome.reason);
      }
      return outcome.status;
    },
    { connection: workerConnection(), concurrency: 3 },
  ),

  new Worker(
    SCHEDULED_QUEUE,
    async (job: Job) => {
      if (job.name === STALE_PAYMENT_JOB) return sweepStalePendingPayments();
      if (job.name === CRYPTO_TRANSFER_JOB) return sweepCryptoTransfers();
      if (job.name === RENEWAL_REMINDER_JOB) return sweepPolicyRenewals();
      if (job.name === MERCHANT_REPORT_JOB) return sendWeeklyMerchantReports();
      if (job.name === SCORECARD_SNAPSHOT_JOB) return takeWeeklyScorecardSnapshot();
      logger.warn({ name: job.name }, 'Unknown scheduled job');
      return undefined;
    },
    { connection: workerConnection(), concurrency: 1 },
  ),
];

for (const worker of workers) {
  worker.on('failed', (job, err) => {
    logger.error(
      { err, queue: worker.name, jobId: job?.id, attemptsMade: job?.attemptsMade },
      'Job failed',
    );
  });
  worker.on('error', (err) => {
    logger.error({ err, queue: worker.name }, 'Worker error');
  });
}

async function bootstrap(): Promise<void> {
  if (!env.QUEUE_ENABLED) {
    // Not fatal: the API on this deployment is sending in-request, so there is
    // simply nothing to drain. Idling here beats crash-looping under
    // `restart: unless-stopped` while somebody fixes the flag.
    logger.warn('QUEUE_ENABLED is off; the API is not enqueuing and this worker will idle');
  }

  await connectPrisma();
  logger.info('Database pool ready');

  // The repeating sweep. upsert, not add: restarting the worker must update
  // the schedule, not accumulate one scheduler per deploy.
  await getQueue(SCHEDULED_QUEUE).upsertJobScheduler(
    STALE_PAYMENT_JOB,
    { every: STALE_PAYMENT_INTERVAL_MS },
    { name: STALE_PAYMENT_JOB },
  );

  await getQueue(SCHEDULED_QUEUE).upsertJobScheduler(
    CRYPTO_TRANSFER_JOB,
    { every: CRYPTO_TRANSFER_INTERVAL_MS },
    { name: CRYPTO_TRANSFER_JOB },
  );

  // W4: daily renewal reminders for WON policies (30/14/3 days out).
  await getQueue(SCHEDULED_QUEUE).upsertJobScheduler(
    RENEWAL_REMINDER_JOB,
    { every: RENEWAL_REMINDER_INTERVAL_MS },
    { name: RENEWAL_REMINDER_JOB },
  );

  // W7: the merchants' "your shop got X views" email, Monday early Tehran —
  // cron rather than `every`, so it lands before the working week regardless
  // of when the worker last restarted.
  await getQueue(SCHEDULED_QUEUE).upsertJobScheduler(
    MERCHANT_REPORT_JOB,
    { pattern: MERCHANT_REPORT_CRON, tz: MERCHANT_REPORT_TZ },
    { name: MERCHANT_REPORT_JOB },
  );

  // W8: freeze last week's scorecard into ScorecardSnapshot, Monday 00:05
  // Tehran — before anyone opens the Monday review screen.
  await getQueue(SCHEDULED_QUEUE).upsertJobScheduler(
    SCORECARD_SNAPSHOT_JOB,
    { pattern: SCORECARD_SNAPSHOT_CRON, tz: SCORECARD_SNAPSHOT_TZ },
    { name: SCORECARD_SNAPSHOT_JOB },
  );

  logger.info({ queues: workers.map((worker) => worker.name) }, 'Worker started');
}

function gracefulShutdown(signal: string): void {
  logger.info(`${signal} received. Shutting down gracefully...`);

  void (async () => {
    try {
      // worker.close() stops taking jobs and waits for the active ones, so a
      // restart never loses a half-sent message.
      await Promise.all(workers.map((worker) => worker.close()));
      logger.info('Workers closed');
      await closeQueues();
      await Promise.allSettled(connections.map((connection) => connection.quit()));
      await disconnectPrisma();
    } catch (err) {
      logger.error({ err }, 'Error during graceful shutdown');
    } finally {
      process.exit(0);
    }
  })();

  setTimeout(() => {
    logger.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

bootstrap().catch((error: unknown) => {
  logger.error({ err: error }, 'Failed to start worker');
  process.exit(1);
});
