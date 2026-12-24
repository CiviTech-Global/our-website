import { logger } from '../../config/logger.js';
import { sweepTransfers } from '../../services/crypto/checkout.service.js';
import { confirmByReference } from '../../services/payment/confirmation.service.js';

/** Finds the transfers whose payers have closed the page, and confirms what they paid for. */
export async function sweepCryptoTransfers(): Promise<{ confirmed: number }> {
  let confirmed = 0;
  for (const reference of await sweepTransfers()) {
    try {
      if ((await confirmByReference(reference)).status === 'SUCCEEDED') confirmed += 1;
    } catch (error) {
      // One that cannot be confirmed must not hold up the rest; it is tried again.
      logger.error({ err: error, reference }, 'Could not confirm a crypto payment');
    }
  }
  if (confirmed > 0) logger.info({ confirmed }, 'Crypto payments confirmed');
  return { confirmed };
}
