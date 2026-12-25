import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forClient, hopPage } from './gateway-hop.js';

const from = (client?: string) => ({ get: (name: string) => (name === 'x-client' ? client : undefined) }) as never;
const started = (redirectUrl: string | null) => ({ redirectUrl, reference: '77' });

beforeEach(() => vi.stubEnv('APP_URL', 'https://example.ir/'));
afterEach(() => vi.unstubAllEnvs());

describe('the way to the gateway', () => {
  it('sends the app through our own page, which gives the gateway its Referer', () => {
    expect(forClient(from('mobile'), started('https://gateway.zibal.ir/start/77'))).toEqual({
      redirectUrl: 'https://example.ir/api/payments/zibal/start/77',
      reference: '77',
    });
  });

  it('leaves the website, and every other payment method, alone', () => {
    const card = started('https://gateway.zibal.ir/start/77');
    const crypto = started('https://example.ir/pay/crypto?ref=77');
    expect(forClient(from(undefined), card)).toBe(card);
    expect(forClient(from('mobile'), crypto)).toBe(crypto);
    expect(forClient(from('mobile'), started(null)).redirectUrl).toBeNull();
  });

  it('passes the buyer on, with a link in case the browser does not', () => {
    const page = hopPage('77');
    expect(page).toContain('content="0;url=https://gateway.zibal.ir/start/77"');
    expect(page).toContain('<a href="https://gateway.zibal.ir/start/77">');
  });
});
