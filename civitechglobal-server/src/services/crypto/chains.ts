import { cleanTxId, tronHex } from './address.js';
import type { Coin } from './coins.js';
import { firstOf, getJson } from './http.js';

/**
 * Reading public blockchains: what arrived at an address, and when.
 *
 * Read-only by nature. Nothing here holds a key or can move a coin; it asks
 * public nodes the question a block explorer answers.
 *
 * Only transfers the network has settled are returned, so a caller can treat
 * every row as money that has arrived.
 */

export interface Incoming {
  txId: string;
  /** In the coin's smallest unit. */
  units: bigint;
  at: Date;
}

/** Tether's own contract. Anyone can issue a token called USDT. */
const USDT_CONTRACT = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

const BTC_CONFIRMATIONS = 2;

async function usdt(address: string, since: Date): Promise<Incoming[]> {
  const { data } = await getJson<{
    data?: Array<{ transaction_id: string; token_info?: { address?: string }; block_timestamp: number; to: string; type: string; value: string }>;
  }>(
    `https://api.trongrid.io/v1/accounts/${address}/transactions/trc20?limit=200&only_confirmed=true&only_to=true` +
      `&contract_address=${USDT_CONTRACT}&min_timestamp=${since.getTime()}`,
  );
  return (data ?? [])
    .filter((row) => row.type === 'Transfer' && row.to === address && row.token_info?.address === USDT_CONTRACT)
    .map((row) => ({ txId: row.transaction_id.toLowerCase(), units: BigInt(row.value), at: new Date(row.block_timestamp) }));
}

async function trx(address: string, since: Date): Promise<Incoming[]> {
  const { data } = await getJson<{
    data?: Array<{
      txID: string;
      block_timestamp: number;
      ret?: Array<{ contractRet?: string }>;
      raw_data?: { contract?: Array<{ type?: string; parameter?: { value?: { amount?: number; to_address?: string } } }> };
    }>;
  }>(
    `https://api.trongrid.io/v1/accounts/${address}/transactions?limit=200&only_confirmed=true&only_to=true&min_timestamp=${since.getTime()}`,
  );
  const own = tronHex(address);
  return (data ?? []).flatMap((row) => {
    const contract = row.raw_data?.contract?.[0];
    const value = contract?.parameter?.value;
    // TransferContract is TRX itself; TransferAssetContract is any token at all.
    if (contract?.type !== 'TransferContract' || row.ret?.[0]?.contractRet !== 'SUCCESS') return [];
    if (value?.to_address !== own || !value?.amount) return [];
    return [{ txId: row.txID.toLowerCase(), units: BigInt(value.amount), at: new Date(row.block_timestamp) }];
  });
}

async function ton(address: string, since: Date): Promise<Incoming[]> {
  const { ok, result } = await getJson<{
    ok: boolean;
    result?: Array<{ utime: number; transaction_id: { hash: string }; in_msg?: { source?: string; value?: string }; out_msgs?: unknown[] }>;
  }>(`https://toncenter.com/api/v2/getTransactions?address=${encodeURIComponent(address)}&limit=100`);
  if (!ok) throw new Error('toncenter refused the request');
  return (result ?? []).flatMap((row) => {
    const at = new Date(row.utime * 1000);
    const units = BigInt(row.in_msg?.value || '0');
    // With an answer going out, the coins may have bounced straight back.
    if (at < since || !row.in_msg?.source || units <= 0n || (row.out_msgs?.length ?? 0) > 0) return [];
    return [{ txId: cleanTxId('TON', row.transaction_id.hash)!, units, at }];
  });
}

const BTC_HOSTS = ['https://blockstream.info/api', 'https://mempool.space/api'];

async function btc(address: string, since: Date): Promise<Incoming[]> {
  return firstOf(
    BTC_HOSTS.map((host) => async () => {
      const [height, rows] = await Promise.all([
        getJson<number>(`${host}/blocks/tip/height`),
        getJson<
          Array<{
            txid: string;
            status: { confirmed: boolean; block_height?: number; block_time?: number };
            vout: Array<{ scriptpubkey_address?: string; value: number }>;
          }>
        >(`${host}/address/${address}/txs`),
      ]);
      return rows.flatMap(({ txid, status, vout }) => {
        if (!status.confirmed || !status.block_height || !status.block_time) return [];
        if (height - status.block_height + 1 < BTC_CONFIRMATIONS) return [];
        const at = new Date(status.block_time * 1000);
        const units = vout.reduce((sum, out) => (out.scriptpubkey_address === address ? sum + BigInt(out.value) : sum), 0n);
        return at < since || units === 0n ? [] : [{ txId: txid, units, at }];
      });
    }),
  );
}

const BSC_HOSTS = ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com', 'https://bsc.drpc.org'];

/**
 * One BNB transfer by its id. Public nodes cannot list what an address
 * received, so for this coin the payer gives us the transaction.
 *
 * Null: not there, or not settled yet.
 */
async function bnb(address: string, txId: string): Promise<Incoming | null> {
  return firstOf(
    BSC_HOSTS.map((host) => async () => {
      const call = async <T>(method: string, params: unknown[]): Promise<T | null> => {
        const answer = await getJson<{ result?: T | null; error?: { message?: string } }>(host, { jsonrpc: '2.0', id: 1, method, params });
        if (answer.error) throw new Error(answer.error.message ?? 'BSC node refused the request');
        return answer.result ?? null;
      };
      const tx = await call<{ to: string | null; value: string; blockNumber: string | null }>('eth_getTransactionByHash', [txId]);
      if (!tx?.blockNumber || tx.to?.toLowerCase() !== address.toLowerCase()) return null;
      const [receipt, finalized, block] = await Promise.all([
        call<{ status: string }>('eth_getTransactionReceipt', [txId]),
        call<{ number: string }>('eth_getBlockByNumber', ['finalized', false]),
        call<{ timestamp: string }>('eth_getBlockByNumber', [tx.blockNumber, false]),
      ]);
      if (receipt?.status !== '0x1' || !finalized || !block || BigInt(finalized.number) < BigInt(tx.blockNumber)) return null;
      return { txId, units: BigInt(tx.value), at: new Date(Number(block.timestamp) * 1000) };
    }),
  );
}

/**
 * What has arrived at an address since a moment.
 *
 * `claimed` are transaction ids payers say they sent; only BNB needs them.
 */
export async function incoming(coin: Coin, address: string, since: Date, claimed: string[]): Promise<Incoming[]> {
  if (coin === 'BNB') {
    const found = await Promise.all([...new Set(claimed)].map((id) => bnb(address, id)));
    return found.filter((row): row is Incoming => row !== null && row.at >= since);
  }

  const key = `${coin} ${address}`;
  const last = answers.get(key);
  // One that looked further back answers this question too.
  if (last && last.since <= since && Date.now() - last.at < SHARE_MS) return last.rows;
  const rows = READERS[coin](address, since);
  if (answers.size > 1_000) answers.clear();
  answers.set(key, { at: Date.now(), since, rows });
  rows.catch(() => answers.delete(key));
  return rows;
}

const READERS = { USDT: usdt, TRX: trx, TON: ton, BTC: btc };

/**
 * Everybody paying the company pays the same address, so payers waiting at
 * the same moment share one answer instead of each asking the public node.
 */
const SHARE_MS = 9_000;
const answers = new Map<string, { at: number; since: Date; rows: Promise<Incoming[]> }>();
