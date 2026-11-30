import { logger } from '../config/logger.js';
import { emailProvider, type EmailMessage } from '../services/email/index.js';
import { enqueueEmail } from './queues.js';

/**
 * Queue-first email with an in-process fallback, for the scheduled jobs.
 *
 * The same contract account-recovery's sendQuietly has, lifted to where the
 * worker jobs can share it: queued when the queue is up (the mail worker then
 * sends it, with BullMQ's retries), sent directly when it is not, and never
 * throwing either way — a merchant report or a renewal reminder failing must
 * not fail the sweep that produced it, and the next run tries again.
 */
export async function sendEmailQuietly(message: EmailMessage): Promise<void> {
  if (await enqueueEmail(message).catch(() => false)) return;
  try {
    await emailProvider().send(message);
  } catch (error) {
    logger.error({ err: error, subject: message.subject }, 'Email delivery failed');
  }
}
