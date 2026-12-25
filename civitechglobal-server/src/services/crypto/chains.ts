import { cleanTxId, tronHex } from './address.js';
import type { Coin } from './coins.js';
import { bnbByTx, usdtArrivals, usdtByTx } from './evm.js';
import { firstOf, getJson } from './http.js';
import { solArrivals, usdtOnSolana } from './solana.js';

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

const DOGE_CONFIRMATIONS = 10;

async function doge(address: string, since: Date): Promise<Incoming[]> {
  const settled = (row: { txId: string; units: bigint; at: Date }) => row.units > 0n && row.at >= since;
  return firstOf([
    async () => {
      const [height, answer] = await Promise.all([
        getJson<number>('https://dogechain.com/chain/Dogecoin/q/getblockcount'),
        getJson<{ success: number; transactions?: Array<{ hash: string; value: string; time: number; block: number | null }> }>(
          `https://dogechain.com/api/v1/address/transactions/${address}/1`,
        ),
      ]);
      if (!answer.success) throw new Error('dogechain refused the request');
      return (answer.transactions ?? [])
        .filter(({ block }) => block && height - block + 1 >= DOGE_CONFIRMATIONS)
        .map(({ hash, value, time }) => ({ txId: hash.toLowerCase(), units: dogeUnits(value), at: new Date(time * 1000) }))
        .filter(settled);
    },
    async () => {
      const { txrefs } = await getJson<{
        txrefs?: Array<{ tx_hash: string; tx_output_n: number; value: number; confirmations: number; confirmed: string }>;
      }>(`https://api.blockcypher.com/v1/doge/main/addrs/${address}?limit=50`);
      const byTx = new Map<string, Incoming>();
      for (const row of txrefs ?? []) {
        // An output of -1 is this address spending, not receiving.
        if (row.tx_output_n < 0 || row.confirmations < DOGE_CONFIRMATIONS) continue;
        const txId = row.tx_hash.toLowerCase();
        byTx.set(txId, { txId, units: (byTx.get(txId)?.units ?? 0n) + BigInt(row.value), at: new Date(row.confirmed) });
      }
      return [...byTx.values()].filter(settled);
    },
  ]);
}

/** "12.30000000" → 1230000000n, without passing through a floating number. */
function dogeUnits(value: string): bigint {
  const [, whole, fraction = ''] = /^(\d+)(?:\.(\d{1,8}))?$/.exec(value) ?? [];
  return whole === undefined ? 0n : BigInt(whole + fraction.padEnd(8, '0'));
}

/** Tether's contract on TON, as the node writes it. */
const TON_USDT = '0:b113a994b5024a16719f69139328eb759596c38a25f59028b146fecdc3621dfe';

async function usdtOnTon(address: string, since: Date): Promise<Incoming[]> {
  const { jetton_transfers: rows } = await getJson<{
    jetton_transfers?: Array<{ amount: string; jetton_master: string; transaction_hash: string; transaction_now: number; transaction_aborted: boolean }>;
  }>(
    `https://toncenter.com/api/v3/jetton/transfers?owner_address=${encodeURIComponent(address)}&direction=in&limit=200&sort=desc` +
      `&jetton_master=${encodeURIComponent(TON_USDT)}&start_utime=${Math.floor(since.getTime() / 1000)}`,
  );
  if (!rows) throw new Error('toncenter refused the request');
  return rows
    .filter((row) => !row.transaction_aborted && row.jetton_master.toLowerCase() === TON_USDT)
    .map((row) => ({ txId: cleanTxId('TON', row.transaction_hash)!, units: BigInt(row.amount), at: new Date(row.transaction_now * 1000) }));
}

/** The coins whose arrivals a public node will list. */
const LISTED: Partial<Record<Coin, (address: string, since: Date) => Promise<Incoming[]>>> = {
  USDT: usdt,
  USDT_BSC: (address, since) => usdtArrivals('BSC', address, since),
  USDT_ETH: (address, since) => usdtArrivals('ETH', address, since),
  USDT_SOL: usdtOnSolana,
  USDT_TON: usdtOnTon,
  TRX: trx,
  TON: ton,
  BTC: btc,
  SOL: solArrivals,
  DOGE: doge,
};

/** The coins looked for by the transaction the payer names: BNB because nothing lists it, the others for what is too old to be listed. */
const NAMED: Partial<Record<Coin, (address: string, txId: string) => Promise<Incoming | null>>> = {
  BNB: bnbByTx,
  USDT_BSC: (address, txId) => usdtByTx('BSC', address, txId),
  USDT_ETH: (address, txId) => usdtByTx('ETH', address, txId),
};

/**
 * What has arrived at an address since a moment.
 *
 * `claimed` are transaction ids payers say they sent: only where to look.
 */
export async function incoming(coin: Coin, address: string, since: Date, claimed: string[]): Promise<Incoming[]> {
  const byName = NAMED[coin];
  const listing = LISTED[coin] ? listed(coin, address, since) : Promise.resolve([]);
  if (!byName || claimed.length === 0) return listing;

  let refusal: unknown;
  const rows = await listing.catch((error: unknown) => {
    refusal = error;
    return [];
  });
  const missing = [...new Set(claimed)].filter((id) => !rows.some((row) => row.txId === id));
  const found = (await Promise.all(missing.map((id) => byName(address, id)))).filter((row): row is Incoming => row !== null && row.at >= since);
  // A silent list is a failure only when the names found nothing either.
  if (refusal && found.length === 0) throw refusal;
  return [...rows, ...found];
}

function listed(coin: Coin, address: string, since: Date): Promise<Incoming[]> {
  const key = `${coin} ${address}`;
  const last = answers.get(key);
  // One that looked further back answers this question too.
  if (last && last.since <= since && Date.now() - last.at < SHARE_MS) return last.rows;
  const rows = LISTED[coin]!(address, since);
  if (answers.size > 1_000) answers.clear();
  answers.set(key, { at: Date.now(), since, rows });
  rows.catch(() => answers.delete(key));
  return rows;
}

/**
 * Everybody paying the company pays the same address, so payers waiting at
 * the same moment share one answer instead of each asking the public node.
 */
const SHARE_MS = 9_000;
const answers = new Map<string, { at: number; since: Date; rows: Promise<Incoming[]> }>();
