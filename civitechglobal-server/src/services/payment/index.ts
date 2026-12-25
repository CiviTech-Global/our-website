import type { PaymentStatus } from '@prisma/client';
import { AppError } from '../../middleware/errorHandler.js';
import { sandboxDriver } from './sandbox.js';
import { zibalDriver } from './zibal.js';
import { cryptoDriver } from './crypto.js';
import { partnerCommissionPercent } from './partner-split.js';

/**
 * Taking money, behind one seam.
 *
 * Zibal is the real gateway; the sandbox driver remains for development and
 * tests. The point of this file is that a gateway is one more object in
 * DRIVERS rather than a change to the order service, the routes or the
 * schema.
 *
 * The seam is deliberately narrow. A gateway does three things worth naming:
 * it is asked to start a payment and says where to send the buyer, it is asked
 * later whether that payment actually happened, and it is sometimes asked to
 * send the money back. Everything else — retries, receipts, reconciliation —
 * is this application's business, not the gateway's.
 *
 * `verify` exists as a separate step on purpose, and is the one part of this
 * that people get wrong. A buyer returning from a gateway is not evidence of
 * payment: the return is a redirect in a browser somebody can edit, replay or
 * fabricate. Money is confirmed by asking the gateway, server to server, which
 * is what verify is for. The sandbox driver is written to behave the same way
 * so that the code calling it cannot quietly grow a dependency on the easier,
 * wrong shape.
 */

/**
 * One beneficiary's share of a shared (split) payment.
 *
 * The gateway settles each share straight to the beneficiary at transaction
 * time (Zibal multiplexing); the unnamed remainder stays with us. Amounts are
 * minor units in the payment's currency, as everywhere else.
 */
export interface PaymentSplit {
  /** Beneficiary Sheba (IR…). */
  iban: string;
  /** Share. The sum of all shares must leave something with the platform. */
  amount: bigint;
}

export interface StartPaymentInput {
  /** Our own order code, quoted back in the gateway's records. */
  orderCode: string;
  /** Minor units, as everywhere else. */
  amount: bigint;
  currency: string;
  /** Where the gateway should send the buyer afterwards. */
  returnUrl: string;
  /** Shown on the gateway's own page where it supports one. */
  description?: string;
  /**
   * Beneficiary shares for a shared payment. Absent/empty is a regular
   * payment: everything settles to the platform account.
   */
  splits?: PaymentSplit[];
}

export interface StartedPayment {
  /** The gateway's identifier for this attempt. */
  reference: string;
  /**
   * Where to send the buyer, or null for a driver that needs no redirect.
   *
   * Null is not "nothing to do": it means the attempt is settled already, as
   * the sandbox driver's immediate mode does.
   */
  redirectUrl: string | null;
  status: PaymentStatus;
}

export interface VerifiedPayment {
  status: PaymentStatus;
  /** The gateway's own words when it refuses. Never translated, never shown raw. */
  failureReason?: string;
}

/** Where a payment stands at the gateway, read without changing anything there. */
export type PaymentProgress = 'PAID' | 'OPEN' | 'NOT_PAID';

export interface PaymentDriver {
  /** Matches PaymentIntent.driver, so a stored row says which of these made it. */
  readonly name: string;
  /** Throws when this deployment has not been given what the gateway needs. */
  assertConfigured?(): void;
  start(input: StartPaymentInput): Promise<StartedPayment>;
  /**
   * Ask the gateway whether the money arrived.
   *
   * Must be safe to call more than once for the same reference: a buyer who
   * refreshes the return page, and a webhook arriving alongside them, both land
   * here.
   */
  verify(reference: string): Promise<VerifiedPayment>;
  /**
   * How the payment stands, for a buyer who never came back. Unlike verify it
   * tells "still on the gateway's page" from "did not pay", so asking early
   * cannot fail a payment somebody is in the middle of.
   */
  inspect?(reference: string): Promise<PaymentProgress>;
  refund?(reference: string, amount: bigint): Promise<VerifiedPayment>;
}

const DRIVERS: Record<string, PaymentDriver> = {
  [sandboxDriver.name]: sandboxDriver,
  [zibalDriver.name]: zibalDriver,
  [cryptoDriver.name]: cryptoDriver,
};

/** How a payer chooses to pay. The card gateway is the deployment's; crypto is ours. */
export type PayMethod = 'card' | 'crypto';

export function driverFor(method: PayMethod): PaymentDriver {
  return method === 'crypto' ? cryptoDriver : activeDriver();
}

/**
 * The driver a new payment should use.
 *
 * Read from the environment rather than chosen per request: which gateway this
 * deployment uses is a property of the deployment, and letting a client pick
 * would let it pick the sandbox.
 */
export function activeDriver(): PaymentDriver {
  // Trimmed BEFORE the fallback, and `||` rather than `??`. Three states all
  // mean "not configured" and all reach here from a real deploy: unset, set to
  // an empty string by a template that had nothing to render, and set to
  // whitespace by a hand-edited env file. `??` accepts the second; putting the
  // trim after the fallback accepts the third. This site has already lost two
  // days to the first version of this mistake — see the note on
  // CANONICAL_ORIGIN in the web bundle.
  const name = (process.env.PAYMENT_DRIVER ?? '').trim().toLowerCase() || 'sandbox';

  // The sandbox marks everything paid. In production that would hand out
  // plans for nothing, so it is refused there — at request time rather than at
  // boot, because a site with no gateway yet is still a working site; it just
  // cannot take money. PAYMENT_ALLOW_SANDBOX exists for a staging deploy that
  // runs in production mode on purpose.
  if (
    name === 'sandbox' &&
    process.env.NODE_ENV === 'production' &&
    (process.env.PAYMENT_ALLOW_SANDBOX ?? '').trim().toLowerCase() !== 'true'
  ) {
    throw new AppError('پرداخت آنلاین هنوز فعال نشده است. به‌زودی امکان خرید فراهم می‌شود.', 503, undefined, {
      code: 'PAYMENTS_UNAVAILABLE',
    });
  }

  const driver = DRIVERS[name];
  if (!driver) {
    // Louder than falling back to the sandbox: a deployment that meant to take
    // real money and names a driver that does not exist must not quietly start
    // marking orders paid for free.
    throw new AppError(`Unknown payment driver: ${name}`, 500);
  }
  return driver;
}

/**
 * Refuse before anything is promised to a buyer.
 *
 * An order holds stock from the moment it is placed, so finding out at the
 * payment step that the site has no gateway leaves goods locked behind an
 * order nobody can pay for.
 *
 * Zibal's public test merchant counts as no gateway in production: it answers
 * "paid" without moving money, and a shop would send its goods for nothing.
 *
 * `otherWay`: this buyer can pay without the card gateway.
 */
export function assertPaymentsReady(otherWay = false): void {
  if (otherWay) return;
  const driver = activeDriver();
  driver.assertConfigured?.();
  if (
    driver.name === 'zibal' &&
    (process.env.ZIBAL_MERCHANT_ID ?? '').trim().toLowerCase() === 'zibal' &&
    process.env.NODE_ENV === 'production' &&
    (process.env.PAYMENT_ALLOW_SANDBOX ?? '').trim().toLowerCase() !== 'true'
  ) {
    throw new AppError('پرداخت آنلاین هنوز فعال نشده است. به‌زودی امکان خرید فراهم می‌شود.', 503, undefined, {
      code: 'PAYMENTS_UNAVAILABLE',
    });
  }
}

/** The driver a stored intent was created with, so verification matches start. */
export function driverByName(name: string): PaymentDriver {
  const driver = DRIVERS[name];
  if (!driver) throw new AppError(`Unknown payment driver: ${name}`, 500);
  return driver;
}

/**
 * The staff-facing snapshot of how this deployment takes money, for the
 * admin payments page. Deliberately metadata only: whether a merchant id
 * exists, never what it is — the merchant key is a credential, and "is it
 * set" is all a screen needs. `testMerchant` is true for Zibal's public test
 * merchant, which is public knowledge and worth showing as a bright badge so
 * nobody mistakes test mode for live money.
 */
export function paymentConfig() {
  const driver = (process.env.PAYMENT_DRIVER ?? '').trim().toLowerCase() || 'sandbox';
  const merchant = (process.env.ZIBAL_MERCHANT_ID ?? '').trim();
  const origin = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  return {
    driver,
    merchantConfigured: merchant.length > 0,
    testMerchant: merchant === 'zibal',
    commissionPercent: partnerCommissionPercent(),
    callbackUrl: `${origin}/api/payments/zibal/callback`,
  };
}

export { sandboxDriver };
