import { randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { checkPayment } from '../crypto/checkout.service.js';
import type { PaymentDriver } from './index.js';

/**
 * Crypto, as one more gateway behind the seam. Its "gateway page" is a page
 * of this site, and its verify reads the public chain. See services/crypto.
 *
 * The reference is the payer's credential for that page, so it is random.
 */
export const cryptoDriver: PaymentDriver = {
  name: 'crypto',

  async start({ returnUrl }) {
    const reference = `cr_${randomBytes(24).toString('hex')}`;
    const origin = env.APP_URL.replace(/\/+$/, '');
    // The language of the page they are paying from.
    const locale = /^\/(en|tr|de|fr|es)(?=\/|$)/.exec(new URL(returnUrl).pathname)?.[0] ?? '';
    return { reference, redirectUrl: `${origin}${locale}/pay/crypto?ref=${reference}`, status: 'PENDING' };
  },

  // Never FAILED: a transfer may still be on its way, and a plan waiting for
  // it would be cancelled.
  async verify(reference) {
    return { status: await checkPayment(reference) };
  },
};
