import type { Incoming } from './chains.js';
import { firstOf, getJson } from './http.js';

/**
 * BNB Smart Chain and Ethereum: BNB itself, and Tether on either.
 *
 * Both speak the same language. Public nodes list a token's recent transfers
 * to an address, and never a plain BNB one, so for BNB the payer names the
 * transaction.
 */

export type EvmNetwork = 'BSC' | 'ETH';

/** For looking one transaction up. */
const NODES: Record<EvmNetwork, string[]> = {
  BSC: ['https://bsc-dataseed.binance.org', 'https://bsc-rpc.publicnode.com', 'https://bsc.drpc.org'],
  ETH: ['https://ethereum-rpc.publicnode.com', 'https://eth.drpc.org', 'https://cloudflare-eth.com'],
};

/** The nodes that list a token's transfers without an account. */
const LISTING: Record<EvmNetwork, string> = {
  BSC: 'https://bsc-rpc.publicnode.com',
  ETH: 'https://ethereum-rpc.publicnode.com',
};
/**
 * How far back they answer: about an hour of BNB Smart Chain, a day of
 * Ethereum. Ours are asked every minute, so that is enough unless we were
 * down; then the payer's transaction id finds it.
 */
const LISTING_BLOCKS = 9_000n;

/** Tether's own contracts. Anyone can issue a token called USDT. */
const USDT: Record<EvmNetwork, string> = {
  BSC: '0x55d398326f99059ff775485246999027b3197955',
  ETH: '0xdac17f958d2ee523a2206206994597c13d831ec7',
};
/** Transfer(address,address,uint256) */
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

interface Log {
  address: string;
  topics: string[];
  data: string;
  transactionHash: string;
  blockNumber: string;
  /** Newer nodes say it with the transfer; otherwise the block is asked. */
  blockTimestamp?: string;
  removed?: boolean;
}
interface Block {
  number: string;
  timestamp: string;
}

async function call<T>(node: string, method: string, params: unknown[]): Promise<T | null> {
  const answer = await getJson<{ result?: T | null; error?: { message?: string } }>(node, { jsonrpc: '2.0', id: 1, method, params });
  if (answer.error) throw new Error(answer.error.message ?? 'The node refused the request');
  return answer.result ?? null;
}

const timeOf = (block: Pick<Block, 'timestamp'>) => new Date(Number(block.timestamp) * 1000);
const asTopic = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, '0')}`;
const isOurs = (log: Log, network: EvmNetwork, address: string) =>
  !log.removed && log.address.toLowerCase() === USDT[network] && log.topics[0] === TRANSFER && log.topics[2]?.toLowerCase() === asTopic(address);

/** One BNB transfer by its id. Null: not there, not to us, or not settled yet. */
export function bnbByTx(address: string, txId: string): Promise<Incoming | null> {
  return firstOf(
    NODES.BSC.map((node) => async () => {
      const tx = await call<{ to: string | null; value: string; blockNumber: string | null }>(node, 'eth_getTransactionByHash', [txId]);
      if (!tx?.blockNumber || tx.to?.toLowerCase() !== address.toLowerCase()) return null;
      const [receipt, finalized, block] = await Promise.all([
        call<{ status: string }>(node, 'eth_getTransactionReceipt', [txId]),
        call<Block>(node, 'eth_getBlockByNumber', ['finalized', false]),
        call<Block>(node, 'eth_getBlockByNumber', [tx.blockNumber, false]),
      ]);
      if (receipt?.status !== '0x1' || !finalized || !block || BigInt(finalized.number) < BigInt(tx.blockNumber)) return null;
      return { txId, units: BigInt(tx.value), at: timeOf(block) };
    }),
  );
}

/** The Tether one transaction brought to an address. */
export function usdtByTx(network: EvmNetwork, address: string, txId: string): Promise<Incoming | null> {
  return firstOf(
    NODES[network].map((node) => async () => {
      const receipt = await call<{ status: string; blockNumber: string; logs: Log[] }>(node, 'eth_getTransactionReceipt', [txId]);
      if (receipt?.status !== '0x1') return null;
      const units = receipt.logs.reduce((sum, log) => (isOurs(log, network, address) ? sum + BigInt(log.data) : sum), 0n);
      if (units === 0n) return null;
      const [finalized, block] = await Promise.all([
        call<Block>(node, 'eth_getBlockByNumber', ['finalized', false]),
        call<Block>(node, 'eth_getBlockByNumber', [receipt.blockNumber, false]),
      ]);
      if (!finalized || !block || BigInt(finalized.number) < BigInt(receipt.blockNumber)) return null;
      return { txId, units, at: timeOf(block) };
    }),
  );
}

/** Every recent Tether transfer to an address that can no longer be undone. */
export async function usdtArrivals(network: EvmNetwork, address: string, since: Date): Promise<Incoming[]> {
  const node = LISTING[network];
  const finalized = await call<Block>(node, 'eth_getBlockByNumber', ['finalized', false]);
  if (!finalized) throw new Error('The node knows no final block');
  const last = BigInt(finalized.number);
  const logs = await call<Log[]>(node, 'eth_getLogs', [
    {
      address: USDT[network],
      fromBlock: `0x${(last > LISTING_BLOCKS ? last - LISTING_BLOCKS : 0n).toString(16)}`,
      toBlock: finalized.number,
      topics: [TRANSFER, null, asTopic(address)],
    },
  ]);

  const byTx = new Map<string, { units: bigint; log: Log }>();
  for (const log of logs ?? []) {
    if (!isOurs(log, network, address)) continue;
    const txId = log.transactionHash.toLowerCase();
    byTx.set(txId, { units: (byTx.get(txId)?.units ?? 0n) + BigInt(log.data), log });
  }
  const rows: Incoming[] = [];
  for (const [txId, { units, log }] of byTx) {
    if (units === 0n) continue;
    const timestamp = log.blockTimestamp ?? (await call<Block>(node, 'eth_getBlockByNumber', [log.blockNumber, false]))?.timestamp;
    if (!timestamp) continue;
    const at = timeOf({ timestamp });
    if (at >= since) rows.push({ txId, units, at });
  }
  return rows;
}
