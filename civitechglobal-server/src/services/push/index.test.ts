import { createECDH } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Choosing the push provider, as the SMS module does: nothing until one is
 * named, the console only off production (it would put every member's
 * notifications in the log), and web push only with its keys.
 */

const pair = createECDH('prime256v1');
const PUBLIC = pair.generateKeys().toString('base64url');
const PRIVATE = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32).toString('base64url');
const NONE = { PUSH_PROVIDER: 'none', VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: '', isProduction: false };
const WEB = { PUSH_PROVIDER: 'webpush', VAPID_PUBLIC_KEY: PUBLIC, VAPID_PRIVATE_KEY: PRIVATE };

const config = vi.hoisted(() => ({
  env: {
    PUSH_PROVIDER: 'none',
    VAPID_PUBLIC_KEY: '',
    VAPID_PRIVATE_KEY: '',
    APP_URL: 'https://site.test',
    isProduction: false,
  },
}));

vi.mock('../../config/env.js', () => config);
vi.mock('../../config/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));

const { pushProvider, resetPushProviderForTests, webPushKey } = await import('./index.js');
const { packSubscription } = await import('./webpush.js');

const browser = (name: string) =>
  packSubscription({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: PUBLIC, auth: 'BTBZMqHH6r4Tts7J_aSIgg' });

function answering(status: (url: string) => number) {
  const fetch = vi.fn(async (url: string, _init: RequestInit) => new Response(null, { status: status(url) }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  resetPushProviderForTests();
  Object.assign(config.env, NONE);
  vi.unstubAllGlobals();
});

describe('the push provider', () => {
  it('is none by default, and offers browsers nothing', () => {
    expect(pushProvider().name).toBe('none');
    expect(webPushKey()).toBeNull();
  });

  it('refuses the console in production', () => {
    Object.assign(config.env, { PUSH_PROVIDER: 'console', isProduction: true });
    expect(() => pushProvider()).toThrow(/not permitted in production/);
  });

  it('refuses web push without its keys', () => {
    config.env.PUSH_PROVIDER = 'webpush';
    expect(() => pushProvider()).toThrow(/VAPID_PUBLIC_KEY/);
    config.env.VAPID_PUBLIC_KEY = PUBLIC;
    expect(() => pushProvider()).toThrow(/VAPID_PRIVATE_KEY/);
  });

  it('sends each browser an encrypted, signed message through its own service', async () => {
    Object.assign(config.env, WEB);
    const fetch = answering(() => 201);
    expect(webPushKey()).toBe(PUBLIC);

    expect(await pushProvider().send([browser('one'), browser('two')], { title: 'Secret title', body: 'B' })).toEqual([]);

    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://fcm.googleapis.com/fcm/send/one',
      'https://fcm.googleapis.com/fcm/send/two',
    ]);
    const init = fetch.mock.calls[0]![1];
    expect(init.headers).toMatchObject({
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Authorization: expect.stringMatching(/^vapid t=.+, k=.+/),
    });
    expect(init.redirect).toBe('error');
    expect(Buffer.from(init.body as Uint8Array).toString('latin1')).not.toContain('Secret title');
  });

  it('gives back the browsers that unsubscribed, even beside one that failed', async () => {
    Object.assign(config.env, WEB);
    answering((url) => (url.endsWith('gone') ? 410 : url.endsWith('bad') ? 500 : 201));
    expect(await pushProvider().send([browser('ok'), browser('gone'), browser('bad')], { title: 'T', body: 'B' })).toEqual([
      browser('gone'),
    ]);
  });

  it('throws when a service refuses, so the caller logs it', async () => {
    Object.assign(config.env, WEB);
    answering(() => 403);
    await expect(pushProvider().send([browser('one')], { title: 'T', body: 'B' })).rejects.toThrow(/fcm\.googleapis\.com responded 403/);
  });

  it('never posts to an address that is not a push service', async () => {
    Object.assign(config.env, WEB);
    const fetch = answering(() => 201);
    const planted = browser('x').replace('https://fcm.googleapis.com', 'https://10.0.0.1');
    expect(await pushProvider().send([planted], { title: 'T', body: 'B' })).toEqual([planted]);
    expect(fetch).not.toHaveBeenCalled();
  });
});
