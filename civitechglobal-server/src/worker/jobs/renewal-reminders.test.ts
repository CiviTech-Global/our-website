import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The renewal sweep's two halves: the threshold arithmetic (pure — a wrong
 * number here is a customer texted three times in one week, or never), and
 * the sweep itself (the query's shape, the claim-before-send guard, and the
 * counter it moves).
 */

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(async (): Promise<unknown[]> => []),
  updateMany: vi.fn(async () => ({ count: 1 })),
  sendSms: vi.fn(async () => ({ status: 'SENT' }) as { status: string }),
  enqueueSms: vi.fn(async () => true),
  sendEmailQuietly: vi.fn(async () => {}),
  smsDateTime: vi.fn(() => ({ day: '25', month: 'آبان', hour: '14', minute: '30' })),
}));

vi.mock('../../config/database.js', () => ({
  prisma: {
    insuranceRequest: { findMany: mocks.findMany, updateMany: mocks.updateMany },
  },
}));
vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../services/sms/dispatch.js', () => ({
  sendSms: mocks.sendSms,
  smsDateTime: mocks.smsDateTime,
}));
vi.mock('../queues.js', () => ({ enqueueSms: mocks.enqueueSms }));
vi.mock('../email.js', () => ({ sendEmailQuietly: mocks.sendEmailQuietly }));

const { thresholdsPassed, sweepPolicyRenewals, RENEWAL_THRESHOLDS_DAYS } = await import(
  './renewal-reminders.js'
);

const NOW = new Date('2026-11-29T09:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(NOW.getTime() + days * DAY_MS);

describe('thresholdsPassed', () => {
  it('counts nothing outside the widest mark', () => {
    expect(thresholdsPassed(inDays(31), NOW)).toBe(0);
  });

  it('counts only the 30-day mark between 30 and 14 days out', () => {
    expect(thresholdsPassed(inDays(20), NOW)).toBe(1);
  });

  it('counts two marks between 14 and 3 days out', () => {
    expect(thresholdsPassed(inDays(10), NOW)).toBe(2);
  });

  it('counts all three inside the final mark', () => {
    expect(thresholdsPassed(inDays(2), NOW)).toBe(3);
  });

  it('treats a mark landed on exactly as passed', () => {
    expect(thresholdsPassed(inDays(30), NOW)).toBe(1);
    expect(thresholdsPassed(inDays(14), NOW)).toBe(2);
    expect(thresholdsPassed(inDays(3), NOW)).toBe(3);
  });

  it('has 30/14/3 as its marks, widest first', () => {
    expect(RENEWAL_THRESHOLDS_DAYS).toEqual([30, 14, 3]);
  });
});

const candidate = (over: Record<string, unknown> = {}) => ({
  id: 'req-1',
  phoneNumber: '09121234567',
  email: 'customer@example.com',
  policyExpiresAt: inDays(20),
  renewalRemindersSent: 0,
  product: { title: 'بیمهٔ عمر' },
  ...over,
});

describe('sweepPolicyRenewals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.enqueueSms.mockResolvedValue(true);
  });

  it('looks only at live WON policies inside the widest mark that still owe a reminder', async () => {
    await sweepPolicyRenewals(NOW);

    const where = (mocks.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0].where;
    expect(where.status).toBe('WON');
    expect(where.renewalRemindersSent).toEqual({ lt: 3 });
    const expiry = where.policyExpiresAt as { gte: Date; lte: Date };
    expect(expiry.gte.getTime()).toBe(NOW.getTime());
    expect(expiry.lte.getTime()).toBe(NOW.getTime() + 30 * DAY_MS);
  });

  it('sends one reminder and moves the counter to the marks passed', async () => {
    mocks.findMany.mockResolvedValue([candidate()]);

    const result = await sweepPolicyRenewals(NOW);

    expect(result).toEqual({ candidates: 1, reminded: 1 });
    // Claimed with the old counter as the guard, moved to the marks passed.
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'req-1', renewalRemindersSent: 0 },
      data: { renewalRemindersSent: 1 },
    });
    expect(mocks.enqueueSms).toHaveBeenCalledWith(
      'renewal',
      { phone: '09121234567' },
      { token: '25', token2: 'آبان' },
    );
    expect(mocks.sendEmailQuietly).toHaveBeenCalledOnce();
  });

  it('falls back to an in-process send when the queue refuses the job', async () => {
    mocks.findMany.mockResolvedValue([candidate()]);
    mocks.enqueueSms.mockResolvedValue(false);

    await sweepPolicyRenewals(NOW);

    expect(mocks.sendSms).toHaveBeenCalledWith(
      'renewal',
      { phone: '09121234567' },
      { token: '25', token2: 'آبان' },
    );
  });

  it('skips a policy whose owed reminders have all gone out', async () => {
    mocks.findMany.mockResolvedValue([candidate({ renewalRemindersSent: 1 })]);

    const result = await sweepPolicyRenewals(NOW);

    expect(result.reminded).toBe(0);
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.enqueueSms).not.toHaveBeenCalled();
  });

  it('sends nothing when another sweep claimed the row first', async () => {
    mocks.findMany.mockResolvedValue([candidate()]);
    mocks.updateMany.mockResolvedValue({ count: 0 });

    const result = await sweepPolicyRenewals(NOW);

    expect(result.reminded).toBe(0);
    expect(mocks.enqueueSms).not.toHaveBeenCalled();
  });

  it('texts without an email when the customer left none', async () => {
    mocks.findMany.mockResolvedValue([candidate({ email: null })]);

    await sweepPolicyRenewals(NOW);

    expect(mocks.enqueueSms).toHaveBeenCalledOnce();
    expect(mocks.sendEmailQuietly).not.toHaveBeenCalled();
  });

  it('catches up in one run after a missed threshold, still sending once', async () => {
    // Three days out with nothing sent yet: all three marks are owed, but the
    // customer gets ONE text now and the counter jumps straight to 3.
    mocks.findMany.mockResolvedValue([candidate({ policyExpiresAt: inDays(2) })]);

    const result = await sweepPolicyRenewals(NOW);

    expect(result.reminded).toBe(1);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'req-1', renewalRemindersSent: 0 },
      data: { renewalRemindersSent: 3 },
    });
    expect(mocks.enqueueSms).toHaveBeenCalledOnce();
  });
});
