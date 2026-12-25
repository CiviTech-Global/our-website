import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.hoisted(() => vi.fn(async (_url: string, _body?: unknown) => ({ data: null })));
vi.mock('@/config/api', () => ({ api: { post } }));

const { leaveWebPush, refreshWebPush, turnOnWebPush, webPushState } = await import('./webPush');

/** 'AQID' is the bytes 1, 2, 3. */
const KEY = 'AQID';

function browser(permission: NotificationPermission, answer: NotificationPermission = permission) {
  let subscription: ReturnType<typeof make> | null = null;
  const make = (key: Uint8Array) => ({
    endpoint: 'https://push.test/me',
    options: { applicationServerKey: key.buffer },
    toJSON: () => ({ endpoint: 'https://push.test/me', keys: { p256dh: 'P', auth: 'A' } }),
    unsubscribe: vi.fn(async () => {
      subscription = null;
      return true;
    }),
  });
  const pushManager = {
    getSubscription: async () => subscription,
    subscribe: vi.fn(async (options: { applicationServerKey: Uint8Array }) => (subscription = make(options.applicationServerKey))),
  };
  const registration = { pushManager };
  const register = vi.fn(async () => registration);
  const notification = {
    permission,
    requestPermission: vi.fn(async () => (notification.permission = answer)),
  };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { register, ready: Promise.resolve(registration), getRegistration: async () => registration },
  });
  return { pushManager, register, notification, has: () => subscription, give: (key: Uint8Array) => (subscription = make(key)) };
}

beforeEach(() => post.mockClear());
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('notifications in this browser', () => {
  it('are not offered where the browser has none', async () => {
    expect(await webPushState()).toBe('unsupported');
    await expect(leaveWebPush()).resolves.toBeUndefined();
    expect(post).not.toHaveBeenCalled();
  });

  it('are subscribed and told to the server once allowed', async () => {
    const it = browser('default', 'granted');
    expect(await webPushState()).toBe('off');
    expect(await turnOnWebPush(KEY, 'en')).toBe('on');
    expect(it.register).toHaveBeenCalledWith('/push-sw.js?base=%2Fen', { scope: '/' });
    expect(post).toHaveBeenCalledWith('/push/browser', {
      endpoint: 'https://push.test/me',
      p256dh: 'P',
      auth: 'A',
      language: 'en',
    });
  });

  it('stay off, with nothing sent, when the person says no', async () => {
    const it = browser('default', 'denied');
    expect(await turnOnWebPush(KEY, 'fa')).toBe('blocked');
    expect(it.pushManager.subscribe).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it('are dropped on signing out, even when the server cannot be told', async () => {
    const it = browser('granted');
    it.give(new Uint8Array([1, 2, 3]));
    post.mockRejectedValueOnce(new Error('offline'));
    await leaveWebPush();
    expect(it.has()).toBeNull();
    expect(post).toHaveBeenCalledWith('/push/browser/off', { endpoint: 'https://push.test/me' });
  });

  it('are quietly put back on the server, and never asked for', async () => {
    const it = browser('granted');
    await refreshWebPush(KEY, 'fa');
    expect(post).not.toHaveBeenCalled();
    it.give(new Uint8Array([1, 2, 3]));
    await refreshWebPush(KEY, 'fa');
    expect(post).toHaveBeenCalledTimes(1);
    expect(it.pushManager.subscribe).not.toHaveBeenCalled();
    expect(it.notification.requestPermission).not.toHaveBeenCalled();
  });

  it('are tried once more when the push service does not answer the first time', async () => {
    vi.useFakeTimers();
    const it = browser('granted');
    it.pushManager.subscribe.mockRejectedValueOnce(new Error('push service error'));
    const done = turnOnWebPush(KEY, 'fa');
    await vi.advanceTimersByTimeAsync(2000);
    vi.useRealTimers();
    expect(await done).toBe('on');
    expect(it.pushManager.subscribe).toHaveBeenCalledTimes(2);
  });

  it('are subscribed again when the server signs with another key', async () => {
    const it = browser('granted');
    it.give(new Uint8Array([9, 9, 9]));
    await refreshWebPush(KEY, 'fa');
    expect(it.pushManager.subscribe).toHaveBeenCalledTimes(1);
  });
});
