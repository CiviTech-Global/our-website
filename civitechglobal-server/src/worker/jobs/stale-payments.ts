import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';

/**
 * The stale-payment sweep — the first tenant of the scheduled queue.
 *
 * A PaymentIntent goes PENDING when the buyer is handed to the gateway. If
 * the buyer never comes back (closed tab, dead phone, a callback lost on the
 * way), the intent sits PENDING forever and nobody knows the money's state
 * without asking the gateway. This sweep is deliberately READ-ONLY for now:
 * it counts the backlog and logs it, so the number is visible before any
 * automated re-verify exists. The actual verify wiring (asking the gateway
 * about each stale reference and settling the intent) lands on top of this
 * job later — it must go through the same idempotent confirm path the
 * callback uses, which is exactly why it is not bolted on here.
 */

/** A PENDING intent younger than this may still have a buyer mid-redirect. */
export const STALE_AFTER_MINUTES = 30;

export async function sweepStalePendingPayments(): Promise<{ stalePending: number }> {
  const cutoff = new Date(Date.now() - STALE_AFTER_MINUTES * 60_000);

  const stalePending = await prisma.paymentIntent.count({
    where: { status: 'PENDING', createdAt: { lt: cutoff } },
  });

  logger.info(
    { stalePending, olderThanMinutes: STALE_AFTER_MINUTES },
    'Stale payment sweep (read-only)',
  );

  return { stalePending };
}
