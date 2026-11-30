import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * sendSmsSafely's routing decision: onto the queue when the worker is there
 * (enqueueSms → true), straight through sendSms when it is not. The direct
 * path is the pre-queue behaviour and must stay byte-for-byte the fallback —
 * same cap, same SmsMessage row — which is why the test watches the provider.
 */

const mocks = vi.hoisted(() => ({
  enqueueSms: vi.fn(),
  sendTemplate: vi.fn(async () => ({ messageId: '991', cost: 1180 })),
  create: vi.fn(async () => ({})),
  incr: vi.fn(async () => 1),
  expire: vi.fn(async () => 1),
  decr: vi.fn(async () => 0),
  env: { SMS_DAILY_CAP: 3, SMS_OTP_TEMPLATE: '', SMS_MEMBER_ALERTS: false },
}));

vi.mock('../../worker/queues.js', () => ({ enqueueSms: mocks.enqueueSms }));
vi.mock('./index.js', () => ({
  canSendSms: () => true,
  smsProvider: () => ({ name: 'kavenegar', sendTemplate: mocks.sendTemplate }),
}));
vi.mock('../../config/database.js', () => ({ prisma: { smsMessage: { create: mocks.create } } }));
vi.mock('../../config/redis.js', () => ({
  redis: { incr: mocks.incr, expire: mocks.expire, decr: mocks.decr },
}));
vi.mock('../../config/env.js', async (importOriginal) => {
  const actual = await importOriginal<{ env: Record<string, unknown> }>();
  return {
    env: new Proxy(actual.env, {
      get: (target, key) =>
        key in mocks.env ? mocks.env[key as keyof typeof mocks.env] : target[key as string],
    }),
  };
});

const { sendSmsSafely } = await import('./dispatch.js');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enqueueSms.mockResolvedValue(true);
});

describe('sendSmsSafely with the queue', () => {
  it('hands the text to the queue and sends nothing itself', async () => {
    sendSmsSafely('received', { phone: '09120000000' }, { token: 'AB12', token2: 'بیمه' });

    await vi.waitFor(() =>
      expect(mocks.enqueueSms).toHaveBeenCalledWith(
        'received',
        { phone: '09120000000' },
        { token: 'AB12', token2: 'بیمه' },
      ),
    );
    // Give the direct path a chance to run before declaring it did not.
    await new Promise((resolve) => setImmediate(resolve));
    expect(mocks.sendTemplate).not.toHaveBeenCalled();
  });

  it('falls back to a direct send when the queue is off or unreachable', async () => {
    mocks.enqueueSms.mockResolvedValue(false);

    sendSmsSafely('received', { phone: '09120000000' }, { token: 'AB12', token2: 'بیمه' });

    await vi.waitFor(() => expect(mocks.sendTemplate).toHaveBeenCalledOnce());
    expect(mocks.create).toHaveBeenCalledOnce(); // the SmsMessage row still lands
  });

  it('still sends directly even if the enqueue helper breaks its never-throws promise', async () => {
    mocks.enqueueSms.mockRejectedValue(new Error('boom'));

    sendSmsSafely('received', { phone: '09120000000' }, { token: 'AB12', token2: 'بیمه' });

    await vi.waitFor(() => expect(mocks.sendTemplate).toHaveBeenCalledOnce());
  });
});
