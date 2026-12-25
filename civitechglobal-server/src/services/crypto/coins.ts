import { AppError } from '../../middleware/errorHandler.js';

/**
 * The coins a payer may choose, and how one payment is told from another.
 *
 * Every payment to a wallet arrives at the same address, so the amount is the
 * signature: the price is rounded up to `grid` and a small random tail is
 * added below it. The database refuses the same amount to the same address
 * twice, ever, so an exact amount names one payment.
 */

export const NETWORKS = ['TRON', 'TON', 'BTC', 'BSC', 'ETH', 'SOL', 'DOGE'] as const;
export type Network = (typeof NETWORKS)[number];

/** One address per network, for every coin on it. */
export type Wallets = Partial<Record<Network, string>>;

/** Plain USDT is the one on TRON, the first we took; the others name their network. */
export const COIN_KEYS = ['USDT', 'USDT_BSC', 'USDT_TON', 'USDT_SOL', 'USDT_ETH', 'TRX', 'TON', 'BTC', 'BNB', 'SOL', 'DOGE'] as const;
export type Coin = (typeof COIN_KEYS)[number];

/** What has a price. Tether is worth the same on every network. */
export const ASSETS = ['USDT', 'TRX', 'TON', 'BTC', 'BNB', 'SOL', 'DOGE'] as const;
export type Asset = (typeof ASSETS)[number];

interface CoinSpec {
  asset: Asset;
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

// A day of grace: it follows the dollar, so a late transfer is worth the same.
const TETHER = { asset: 'USDT', decimals: 6, grid: 10_000n, tailUnit: 1n, tailMax: 9_999, minutes: 60, graceMinutes: 24 * 60, minimum: 0n } as const;

export const COINS: Record<Coin, CoinSpec> = {
  USDT: { ...TETHER, network: 'TRON' },
  // Eighteen decimals on this network alone; the tail stays within the first six.
  USDT_BSC: { ...TETHER, network: 'BSC', decimals: 18, grid: 10n ** 16n, tailUnit: 10n ** 12n },
  USDT_TON: { ...TETHER, network: 'TON' },
  USDT_SOL: { ...TETHER, network: 'SOL' },
  // Sending it can cost a few dollars.
  USDT_ETH: { ...TETHER, network: 'ETH', minimum: 10_000_000n },
  TRX: { asset: 'TRX', network: 'TRON', decimals: 6, grid: 10_000n, tailUnit: 1n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
  TON: { asset: 'TON', network: 'TON', decimals: 9, grid: 1_000_000n, tailUnit: 100n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
  // Judged by the block's time, and a block can be an hour coming.
  BTC: { asset: 'BTC', network: 'BTC', decimals: 8, grid: 1_000n, tailUnit: 1n, tailMax: 999, minutes: 20, graceMinutes: 120, minimum: 10_000n },
  BNB: { asset: 'BNB', network: 'BSC', decimals: 18, grid: 10n ** 14n, tailUnit: 10n ** 10n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 0n },
  // Below this a wallet that is new to Solana cannot be opened by the transfer.
  SOL: { asset: 'SOL', network: 'SOL', decimals: 9, grid: 1_000_000n, tailUnit: 100n, tailMax: 9_999, minutes: 20, graceMinutes: 15, minimum: 1_000_000n },
  DOGE: { asset: 'DOGE', network: 'DOGE', decimals: 8, grid: 1_000_000n, tailUnit: 100n, tailMax: 9_999, minutes: 20, graceMinutes: 30, minimum: 100_000_000n },
};

/** For a person: "USDT (BSC)", "DOGE". */
export function coinLabel(coin: Coin): string {
  const { asset, network } = COINS[coin];
  return asset === 'USDT' ? `USDT (${network})` : asset;
}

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
