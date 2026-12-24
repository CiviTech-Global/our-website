import { AppError } from '../../middleware/errorHandler.js';

/**
 * The coins a payer may choose, and how one payment is told from another.
 *
 * Every payment to a wallet arrives at the same address, so the amount is the
 * signature: the price is rounded up to `grid` and a small random tail is
 * added below it. The database refuses the same amount to the same address
 * twice, ever, so an exact amount names one payment.
 */

export const NETWORKS = ['TRON', 'TON', 'BTC', 'BSC'] as const;
export type Network = (typeof NETWORKS)[number];

/** One address per network. USDT and TRX share the TRON one. */
export type Wallets = Partial<Record<Network, string>>;

export const COIN_KEYS = ['USDT', 'TRX', 'TON', 'BTC', 'BNB'] as const;
export type Coin = (typeof COIN_KEYS)[number];

interface CoinSpec {
  network: Network;
  decimals: number;
  /** Round the price up to this, in the coin's smallest unit. */
  grid: bigint;
  tailUnit: bigint;
  tailMax: number;
  /** How long a price holds. */
  minutes: number;
  /** How long after that a transfer still counts, for a slow network. */
  graceMinutes: number;
  /** Below this the network's own fee makes no sense. */
  minimum: bigint;
}

export const COINS: Record<Coin, CoinSpec> = {
  // A day of grace: it follows the dollar, so a late transfer is worth the same.
  USDT: { network: 'TRON', decimals: 6, grid: 10_000n, tailUnit: 1n, tailMax: 9_999, minutes: 60, graceMinutes: 24 * 60, minimum: 0n },
  TRX: { network: 'TRON', decimals: 6, grid: 10_000n, tailUnit: 1n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
  TON: { network: 'TON', decimals: 9, grid: 1_000_000n, tailUnit: 100n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
  // Judged by the block's time, and a block can be an hour coming.
  BTC: { network: 'BTC', decimals: 8, grid: 1_000n, tailUnit: 1n, tailMax: 999, minutes: 20, graceMinutes: 120, minimum: 10_000n },
  BNB: { network: 'BSC', decimals: 18, grid: 10n ** 14n, tailUnit: 10n ** 10n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
};

export function isCoin(value: string): value is Coin {
  return (COIN_KEYS as readonly string[]).includes(value);
}

export function coinOf(value: string): Coin {
  if (!isCoin(value)) throw new AppError('این ارز پشتیبانی نمی‌شود.', 400);
  return value;
}

/** Whole toman to the coin's smallest unit, rounded up, before the tail. */
export function toUnits(toman: bigint, rate: bigint, coin: Coin): bigint {
  const { decimals, grid } = COINS[coin];
  const units = (toman * 10n ** BigInt(decimals) + rate - 1n) / rate;
  return ((units + grid - 1n) / grid) * grid;
}

/** 43210037 → "43.210037": what the payer types into their wallet. */
export function formatUnits(units: bigint, coin: Coin): string {
  const { decimals } = COINS[coin];
  const digits = units.toString().padStart(decimals + 1, '0');
  const fraction = digits.slice(-decimals).replace(/0+$/, '');
  return fraction ? `${digits.slice(0, -decimals)}.${fraction}` : digits.slice(0, -decimals);
}
