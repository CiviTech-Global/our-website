import { usdtAccountOf } from './address.js';
import type { Incoming } from './chains.js';
import { firstOf, getJson } from './http.js';

/**
 * Solana: SOL itself, and Tether on it.
 *
 * The network lists which transactions touched an account, and each has to be
 * opened to see what it brought. What was opened is remembered: a public
 * address collects advertising "dust", and none of it needs reading twice.
 */

const NODES = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
/** Tether's own mint. Anyone can issue a token called USDT. */
const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
/** One round's share, so a flood of dust cannot hold a payer's page. The rest follow. */
const OPEN_AT_ONCE = 20;

interface TokenBalance {
  accountIndex: number;
  mint: string;
  owner?: string;
  uiTokenAmount: { amount: string };
}
interface Transaction {
  meta: {
    err: unknown;
    preBalances: number[];
    postBalances: number[];
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
  transaction: { message: { accountKeys: Array<{ pubkey: string }> } };
}

const call = <T>(method: string, params: unknown[]): Promise<T | null> =>
  firstOf(
    NODES.map((node) => async () => {
      const answer = await getJson<{ result?: T | null; error?: { message?: string } }>(node, { jsonrpc: '2.0', id: 1, method, params });
      if (answer.error) throw new Error(answer.error.message ?? 'The node refused the request');
      return answer.result ?? null;
    }),
  );

const opened = new Map<string, bigint>();

/** `account` is the one to watch; `read` says what a transaction brought it. */
async function arrivals(account: string, since: Date, read: (tx: Transaction) => bigint): Promise<Incoming[]> {
  const listed = await call<Array<{ signature: string; blockTime: number | null; err: unknown }>>('getSignaturesForAddress', [
    account,
    { limit: 1_000, commitment: 'finalized' },
  ]);
  const rows = (listed ?? [])
    .flatMap(({ signature, blockTime, err }) => {
      const at = new Date((blockTime ?? 0) * 1000);
      return err || at < since ? [] : [{ signature, at }];
    })
    .reverse(); // Oldest first, so what is left for the next round is the newest.

  let left = OPEN_AT_ONCE;
  const found: Incoming[] = [];
  for (const { signature, at } of rows) {
    const key = `${account} ${signature}`;
    let units = opened.get(key);
    if (units === undefined) {
      if (left-- <= 0) break;
      const tx = await call<Transaction>('getTransaction', [
        signature,
        { encoding: 'jsonParsed', commitment: 'finalized', maxSupportedTransactionVersion: 1 },
      ]);
      // Listed but not served yet: asked again next time.
      if (!tx?.meta) continue;
      units = tx.meta.err ? 0n : read(tx);
      if (opened.size > 20_000) opened.clear();
      opened.set(key, units);
    }
    if (units > 0n) found.push({ txId: signature, units, at });
  }
  return found;
}

export function solArrivals(address: string, since: Date): Promise<Incoming[]> {
  return arrivals(address, since, ({ meta, transaction }) => {
    const at = transaction.message.accountKeys.findIndex(({ pubkey }) => pubkey === address);
    return at < 0 ? 0n : BigInt(meta!.postBalances[at] ?? 0) - BigInt(meta!.preBalances[at] ?? 0);
  });
}

export function usdtOnSolana(address: string, since: Date): Promise<Incoming[]> {
  const held = (rows: TokenBalance[] | undefined) =>
    (rows ?? []).reduce((sum, row) => (row.mint === USDT_MINT && row.owner === address ? sum + BigInt(row.uiTokenAmount.amount) : sum), 0n);
  return arrivals(usdtAccountOf(address), since, ({ meta }) => held(meta!.postTokenBalances) - held(meta!.preTokenBalances));
}
