import { logger } from '../../config/logger.js';
import { AppError } from '../../middleware/errorHandler.js';
import { ASSETS, COINS, COIN_KEYS, type Asset, type Coin } from './coins.js';
import { getJson } from './http.js';

/**
 * What one coin costs in toman, now.
 *
 * Two independent sources must agree within 3% or the coin is not offered. A
 * single wrong quote would sell a plan for nothing, and nothing here could
 * get the money back.
 */

const FRESH_MS = 60_000;
/** A price this old is still better than none while the sources are down. */
const STALE_MS = 5 * 60_000;
const AGREE_WITHIN = 0.03;

type Prices = Partial<Record<Asset, number>>;

/** What the two Iranian exchanges trade against the toman. */
const TRADED_HERE = ['USDT', 'TRX', 'BTC', 'BNB', 'SOL', 'DOGE'] as const;

const positive = (value: unknown): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const middle = (a: unknown, b: unknown): number | undefined => {
  const [low, high] = [positive(a), positive(b)];
  return low && high ? (low + high) / 2 : undefined;
};

/** Nobitex, in rial. Coins it does not trade are left out. */
async function nobitex(): Promise<Prices> {
  const data = await getJson<{ stats?: Record<string, { bestSell?: string; bestBuy?: string } | undefined> }>(
    `https://apiv2.nobitex.ir/market/stats?srcCurrency=${TRADED_HERE.join(',').toLowerCase()}&dstCurrency=rls`,
  );
  const prices: Prices = {};
  for (const coin of TRADED_HERE) {
    const stat = data.stats?.[`${coin.toLowerCase()}-rls`];
    const rial = middle(stat?.bestBuy, stat?.bestSell);
    if (rial) prices[coin] = rial / 10;
  }
  return prices;
}

/** Wallex, in toman. */
async function wallex(): Promise<Prices> {
  const data = await getJson<{ result?: { symbols?: Record<string, { stats?: { bidPrice?: string; askPrice?: string } } | undefined> } }>(
    'https://api.wallex.ir/v1/markets',
  );
  const prices: Prices = {};
  for (const coin of TRADED_HERE) {
    const stats = data.result?.symbols?.[`${coin}TMN`]?.stats;
    const toman = middle(stats?.bidPrice, stats?.askPrice);
    if (toman) prices[coin] = toman;
  }
  return prices;
}

const GECKO = { TRX: 'tron', TON: 'the-open-network', BTC: 'bitcoin', BNB: 'binancecoin', SOL: 'solana', DOGE: 'dogecoin' } as const;

/** Dollar prices, divided by Tether's own so they can be multiplied by its toman price. */
async function coingecko(): Promise<Prices> {
  const data = await getJson<Record<string, { usd?: number } | undefined>>(
    `https://api.coingecko.com/api/v3/simple/price?ids=tether,${Object.values(GECKO).join(',')}&vs_currencies=usd`,
  );
  const tether = positive(data.tether?.usd);
  const prices: Prices = {};
  if (!tether) return prices;
  for (const [coin, id] of Object.entries(GECKO) as Array<[keyof typeof GECKO, string]>) {
    const usd = positive(data[id]?.usd);
    if (usd) prices[coin] = usd / tether;
  }
  return prices;
}

async function tonapi(): Promise<Prices> {
  const data = await getJson<{ rates?: { TON?: { prices?: { USD?: number } } } }>(
    'https://tonapi.io/v2/rates?tokens=ton&currencies=usd',
  );
  return { TON: positive(data.rates?.TON?.prices?.USD) };
}

/** The middle of the quotes when at least two agree; otherwise nothing. */
export function agreed(quotes: Array<number | undefined>): number | undefined {
  const known = quotes.filter((quote): quote is number => quote !== undefined).sort((a, b) => a - b);
  // The closest pair, so one source gone wrong cannot outvote two that agree.
  let best: [number, number] | undefined;
  for (let i = 1; i < known.length; i++) {
    const [low, high] = [known[i - 1], known[i]];
    if (high / low - 1 <= AGREE_WITHIN && (!best || high / low < best[1] / best[0])) best = [low, high];
  }
  return best && (best[0] + best[1]) / 2;
}

async function load(): Promise<Partial<Record<Coin, bigint>>> {
  const settle = async (name: string, source: () => Promise<Prices>): Promise<Prices> => {
    try {
      return await source();
    } catch (error) {
      logger.warn({ err: error, source: name }, 'Crypto price source did not answer');
      return {};
    }
  };
  const [a, b, world, ton] = await Promise.all([
    settle('nobitex', nobitex),
    settle('wallex', wallex),
    settle('coingecko', coingecko),
    settle('tonapi', tonapi),
  ]);
  const tether = agreed([a.USDT, b.USDT]);
  const inToman = (dollars: number | undefined) => (dollars && tether ? dollars * tether : undefined);
  const rates: Partial<Record<Asset, number>> = Object.fromEntries(
    ASSETS.map((asset) => [asset, asset === 'USDT' ? tether : agreed([a[asset], b[asset], inToman(world[asset]), inToman(ton[asset])])]),
  );
  return Object.fromEntries(
    COIN_KEYS.flatMap((coin) => {
      const rate = Math.round(rates[COINS[coin].asset] ?? 0);
      return rate > 0 ? [[coin, BigInt(rate)]] : [];
    }),
  );
}

let cached: { at: number; rates: Partial<Record<Coin, bigint>> } | null = null;
let loading: Promise<Partial<Record<Coin, bigint>>> | null = null;

/** Whole toman for one coin; a coin without an agreed price is missing. */
export async function tomanRates(): Promise<Partial<Record<Coin, bigint>>> {
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.rates;
  loading ??= load().finally(() => {
    loading = null;
  });
  const rates = await loading;
  if (Object.keys(rates).length > 0) cached = { at: Date.now(), rates };
  else if (cached && Date.now() - cached.at < STALE_MS) return cached.rates;
  return rates;
}

export async function rateOf(coin: Coin): Promise<bigint> {
  const rate = (await tomanRates())[coin];
  if (!rate) throw new AppError('نرخ این ارز اکنون در دسترس نیست. ارز دیگری انتخاب کنید یا کمی بعد تلاش کنید.', 503);
  return rate;
}

/** For tests: forget what was loaded. */
export function forgetRates(): void {
  cached = null;
}
