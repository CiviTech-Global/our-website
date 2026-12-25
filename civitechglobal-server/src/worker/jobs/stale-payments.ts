import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { confirmByReference } from '../../services/payment/confirmation.service.js';
import { driverByName } from '../../services/payment/index.js';

/**
 * Payments whose buyer never came back.
 *
 * A PaymentIntent goes PENDING when the buyer is handed to the gateway, and is
 * settled when their browser returns. A closed tab or a dead phone after
 * paying leaves the money taken and nobody told, so this asks the gateway
 * about each open attempt. Paid ones go through the same idempotent confirm
 * path the callback uses. The gateway gives money back when a payment is not
 * confirmed in time, which is why this runs often and starts early.
 *
 * Asking is read-only (`inspect`), so a buyer still on the gateway's page is
 * left alone; one that never paid is closed once it is old enough.
 */

/** Younger than this, the buyer's own return is about to answer. */
export const STALE_AFTER_MINUTES = 5;
/** Open longer than this and still unpaid: nobody is coming back to it. */
export const ABANDONED_AFTER_MINUTES = 120;
/** One run's share, so a slow gateway cannot hold up the other scheduled jobs. */
const BATCH = 40;

export async function sweepStalePendingPayments(): Promise<{ checked: number; confirmed: number }> {
  const now = Date.now();
  const open = await prisma.paymentIntent.findMany({
    // Crypto has its own watcher; the sandbox settles nothing by itself.
    where: { status: 'PENDING', driver: 'zibal', createdAt: { lt: new Date(now - STALE_AFTER_MINUTES * 60_000) } },
    // Newest first: those are the ones that can still be saved, and a few old
    // ones the gateway will not answer about must not fill every batch.
    orderBy: { createdAt: 'desc' },
    take: BATCH,
    select: { reference: true, driver: true, createdAt: true },
  });

  let confirmed = 0;
  let unanswered = 0;
  for (const intent of open) {
    if (!intent.reference) continue;
    try {
      const progress = (await driverByName(intent.driver).inspect?.(intent.reference)) ?? 'OPEN';
      const abandoned = now - intent.createdAt.getTime() > ABANDONED_AFTER_MINUTES * 60_000;
      unanswered = 0;
      if (progress !== 'PAID' && !abandoned) continue;
      if ((await confirmByReference(intent.reference)).status === 'SUCCEEDED') confirmed += 1;
    } catch (error) {
      // One unreadable answer must not stop the rest; the next run asks again.
      logger.warn({ err: error, reference: intent.reference }, 'Could not settle a stale payment');
      // The gateway itself is down: each further question would wait it out.
      if (++unanswered >= 3) break;
    }
  }

  if (open.length > 0) logger.info({ checked: open.length, confirmed }, 'Stale payment sweep');
  return { checked: open.length, confirmed };
}
