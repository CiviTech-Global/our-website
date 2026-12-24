import type { Request } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanTxId, isAddress, keccak256 } from './address.js';
import { incoming } from './chains.js';
import { formatUnits, toUnits } from './coins.js';
import { agreed } from './rates.js';
import { isOutsideIran, mayUseCrypto } from './visitor.js';

/** Real, public addresses: published examples and well-known contracts. */
const GOOD = {
  TRON: ['TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', 'TMuA6YqfCeX8EhbfYEg5y7S4DqzSJireY9'],
  TON: ['EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N'],
  BTC: [
    '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
    '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy',
    'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
    'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr',
  ],
  BSC: ['0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed', '0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed'],
} as const;

/** One character swapped for another of the same alphabet. */
function mistype(address: string): string {
  const at = address.length - 5;
  const next = address[at] === 'a' ? 'c' : 'a';
  return address.slice(0, at) + next + address.slice(at + 1);
}

describe('wallet addresses', () => {
  it('computes the original Keccak-256', () => {
    expect(keccak256('')).toBe('c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
    expect(keccak256('abc')).toBe('4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45');
  });

  for (const network of ['TRON', 'TON', 'BTC', 'BSC'] as const) {
    it(`accepts real ${network} addresses and catches a typing mistake`, () => {
      for (const address of GOOD[network]) expect(isAddress(network, address), address).toBe(true);
      expect(isAddress(network, mistype(GOOD[network][0]))).toBe(false);
      expect(isAddress(network, '')).toBe(false);
      expect(isAddress(network, `${GOOD[network][0]} `)).toBe(false);
    });
  }

  it('refuses an address of another network', () => {
    expect(isAddress('BTC', GOOD.TRON[0])).toBe(false);
    expect(isAddress('TRON', GOOD.BTC[0])).toBe(false);
    expect(isAddress('BSC', GOOD.TON[0])).toBe(false);
  });

  it('reads a transaction id in each form it is copied in', () => {
    const hex = 'ab'.repeat(32);
    expect(cleanTxId('BSC', hex.toUpperCase())).toBe(`0x${hex}`);
    expect(cleanTxId('TRON', `0x${hex}`)).toBe(hex);
    expect(cleanTxId('TON', Buffer.from(hex, 'hex').toString('base64'))).toBe(hex);
    expect(cleanTxId('BTC', 'https://example.com')).toBeNull();
  });
});

describe('amounts', () => {
  it('rounds a price up, never down', () => {
    // 1,000,000 toman at 291,520 is 3.4303 USDT.
    expect(toUnits(1_000_000n, 291_520n, 'USDT')).toBe(3_440_000n);
    expect(toUnits(291_520n, 291_520n, 'USDT')).toBe(1_000_000n);
  });

  it('writes units the way a wallet takes them', () => {
    expect(formatUnits(3_440_037n, 'USDT')).toBe('3.440037');
    expect(formatUnits(10n ** 19n, 'BNB')).toBe('10');
    expect(formatUnits(5n, 'BTC')).toBe('0.00000005');
  });

  it('takes a price only when two sources agree', () => {
    expect(agreed([100, 101, undefined])).toBe(100.5);
    expect(agreed([100, 101, 5000])).toBe(100.5);
    expect(agreed([100, 110])).toBeUndefined();
    expect(agreed([100])).toBeUndefined();
  });
});

describe('who is offered crypto', () => {
  const visitor = (ip: string, locale?: string) => mayUseCrypto({ ip, headers: locale ? { 'x-locale': locale } : {} } as unknown as Request);

  it('knows an Iranian address from another', () => {
    expect(isOutsideIran('2.144.0.1')).toBe(false);
    expect(isOutsideIran('::ffff:2.176.0.1')).toBe(false);
    expect(isOutsideIran('8.8.8.8')).toBe(true);
    expect(isOutsideIran('2001:4860:4860::8888')).toBe(true);
  });

  it('does not take an unknown address for a foreign one', () => {
    for (const ip of [undefined, '', '127.0.0.1', '10.1.2.3', '::1', 'fe80::1']) expect(isOutsideIran(ip)).toBe(false);
  });

  it('is another language, or another country', () => {
    expect(visitor('2.144.0.1', 'en')).toBe(true);
    expect(visitor('8.8.8.8', 'fa')).toBe(true);
    expect(visitor('2.144.0.1', 'fa')).toBe(false);
    expect(visitor('2.144.0.1')).toBe(false);
    expect(visitor('2.144.0.1', 'xx')).toBe(false);
  });
});

describe('reading the chains', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = (match: (url: string, body: { method?: string }) => unknown) =>
    vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) =>
      Response.json(match(url, init?.body ? (JSON.parse(init.body) as { method: string }) : {})),
    );
  const since = new Date('2026-12-24T00:00:00Z');
  const at = Date.parse('2026-12-24T10:00:00Z');
  const [tron, sender] = GOOD.TRON;

  it("counts only Tether's own token as USDT", async () => {
    const row = { transaction_id: 'A1', block_timestamp: at, to: tron, type: 'Transfer', value: '3440037' };
    answers(() => ({
      data: [
        { ...row, token_info: { address: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' } },
        { ...row, transaction_id: 'FAKE', token_info: { address: sender } },
        { ...row, transaction_id: 'APPROVE', type: 'Approval', token_info: { address: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' } },
      ],
    }));
    expect(await incoming('USDT', tron, since, [])).toEqual([{ txId: 'a1', units: 3_440_037n, at: new Date(at) }]);
  });

  it('counts a TRX transfer, and not a token or a failed one', async () => {
    const own = '41a614f803b6fd780986a42c78ec9c7f77e6ded13c';
    const row = (txID: string, type: string, contractRet = 'SUCCESS') => ({
      txID,
      block_timestamp: at,
      ret: [{ contractRet }],
      raw_data: { contract: [{ type, parameter: { value: { amount: 5, to_address: own } } }] },
    });
    answers(() => ({ data: [row('t1', 'TransferContract'), row('t2', 'TransferAssetContract'), row('t3', 'TransferContract', 'REVERT')] }));
    expect((await incoming('TRX', tron, since, [])).map((tx) => tx.txId)).toEqual(['t1']);
  });

  it('does not count TON that bounced back', async () => {
    const hash = Buffer.alloc(32, 7).toString('base64');
    const row = (out_msgs: unknown[]) => ({ utime: at / 1000, transaction_id: { hash }, in_msg: { source: 'x', value: '9' }, out_msgs });
    answers(() => ({ ok: true, result: [row([]), row([{}])] }));
    expect(await incoming('TON', GOOD.TON[0], since, [])).toEqual([{ txId: '07'.repeat(32), units: 9n, at: new Date(at) }]);
  });

  it('asks once for everybody waiting on the same address, and again after a refusal', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    // Ahead of the turns the tests above took.
    vi.setSystemTime(Date.now() + 60_000);
    const [, address] = GOOD.TRON;
    const asked: number[] = [];
    vi.stubGlobal('fetch', async () => {
      asked.push(Date.now());
      return asked.length === 1 ? new Response('slow down', { status: 429 }) : Response.json({ data: [] });
    });
    const both = Promise.all([incoming('TRX', address, since, []), incoming('TRX', address, since, [])]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    await both;
    expect(asked).toHaveLength(2);

    // Older transfers are a different question, and an answer goes stale.
    vi.advanceTimersByTime(2_000);
    await incoming('TRX', address, new Date(since.getTime() - 1), []);
    expect(asked).toHaveLength(3);
    vi.advanceTimersByTime(10_000);
    await incoming('TRX', address, since, []);
    expect(asked).toHaveLength(4);
    vi.useRealTimers();
  });

  it('waits for a second Bitcoin confirmation', async () => {
    const [address] = GOOD.BTC;
    const row = (txid: string, block_height: number) => ({
      txid,
      status: { confirmed: true, block_height, block_time: at / 1000 },
      vout: [{ scriptpubkey_address: address, value: 12_345 }, { scriptpubkey_address: 'other', value: 1 }],
    });
    answers((url) => (url.endsWith('/height') ? 100 : [row('old', 99), row('new', 100)]));
    expect(await incoming('BTC', address, since, [])).toEqual([{ txId: 'old', units: 12_345n, at: new Date(at) }]);
  });

  it('takes a BNB transfer only when it succeeded, is final and came to us', async () => {
    const [address] = GOOD.BSC;
    const id = `0x${'1'.repeat(64)}`;
    const chain = (to: string, status: string, finalized: string) =>
      answers((_url, { method }) => ({
        result:
          method === 'eth_getTransactionByHash'
            ? { to, value: '0xde0b6b3a7640000', blockNumber: '0x10' }
            : method === 'eth_getTransactionReceipt'
              ? { status }
              : { number: finalized, timestamp: `0x${(at / 1000).toString(16)}` },
      }));
    chain(address.toLowerCase(), '0x1', '0x10');
    expect(await incoming('BNB', address, since, [id])).toEqual([{ txId: id, units: 10n ** 18n, at: new Date(at) }]);
    chain(address, '0x0', '0x10');
    expect(await incoming('BNB', address, since, [id])).toEqual([]);
    chain(address, '0x1', '0xf');
    expect(await incoming('BNB', address, since, [id])).toEqual([]);
    chain(`0x${'2'.repeat(40)}`, '0x1', '0x10');
    expect(await incoming('BNB', address, since, [id])).toEqual([]);
  });
});
