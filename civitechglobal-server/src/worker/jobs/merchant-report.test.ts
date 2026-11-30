import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The weekly merchant report. What is pinned here is the week arithmetic —
 * a report quoting the wrong seven days is worse than none — and the
 * aggregation the merchant is quoted, plus the two rules of sending: only
 * businesses with activity, only owners with a live account.
 */

const mocks = vi.hoisted(() => ({
  eventGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  orderGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  findManyBusiness: vi.fn(async (): Promise<unknown[]> => []),
  sendEmailQuietly: vi.fn(async () => {}),
}));

vi.mock('../../config/database.js', () => ({
  prisma: {
    businessEvent: { groupBy: mocks.eventGroupBy },
    order: { groupBy: mocks.orderGroupBy },
    business: { findMany: mocks.findManyBusiness },
  },
}));
vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../email.js', () => ({ sendEmailQuietly: mocks.sendEmailQuietly }));

const { lastIsoWeekRange, summarizeActivity, sendWeeklyMerchantReports } = await import(
  './merchant-report.js'
);

describe('lastIsoWeekRange', () => {
  // Tehran is UTC+03:30 year-round; Mondays there start at 20:30 UTC Sunday.
  it('returns the Mon→Mon week before a midweek run, in Tehran time', () => {
    // Wednesday 2026-11-25 12:00 UTC = Wednesday 15:30 Tehran.
    const { start, end } = lastIsoWeekRange(new Date('2026-11-25T12:00:00Z'));

    expect(end.toISOString()).toBe('2026-11-22T20:30:00.000Z'); // Mon 23rd 00:00 Tehran
    expect(start.toISOString()).toBe('2026-11-15T20:30:00.000Z'); // Mon 16th 00:00 Tehran
  });

  it('reports the week that just closed when run Monday early Tehran', () => {
    // The scheduled slot: Monday 2026-11-23 06:00 Tehran = 02:30 UTC.
    const { start, end } = lastIsoWeekRange(new Date('2026-11-23T02:30:00Z'));

    expect(end.toISOString()).toBe('2026-11-22T20:30:00.000Z');
    expect(start.toISOString()).toBe('2026-11-15T20:30:00.000Z');
  });

  it('rolls over at Tehran midnight, not UTC midnight', () => {
    // Sunday 21:00 UTC is already Monday 00:30 in Tehran.
    const { end } = lastIsoWeekRange(new Date('2026-11-29T21:00:00Z'));
    expect(end.toISOString()).toBe('2026-11-29T20:30:00.000Z'); // Mon 30th 00:00 Tehran
  });

  it('always spans exactly seven days', () => {
    const { start, end } = lastIsoWeekRange(new Date('2026-11-25T12:00:00Z'));
    expect(end.getTime() - start.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
  });
});

describe('summarizeActivity', () => {
  it('folds per-kind event counts and order counts into one summary per business', () => {
    const summaries = summarizeActivity(
      [
        { businessId: 'b1', kind: 'VIEW', count: 40 },
        { businessId: 'b1', kind: 'CALL', count: 3 },
        { businessId: 'b1', kind: 'CLICK', count: 7 },
        { businessId: 'b2', kind: 'MESSAGE', count: 2 },
      ],
      [{ businessId: 'b1', count: 5 }],
    );

    expect(summaries.get('b1')).toEqual({
      views: 40,
      calls: 3,
      messages: 0,
      clicks: 7,
      orders: 5,
      total: 55,
    });
    expect(summaries.get('b2')).toMatchObject({ messages: 2, total: 2 });
  });

  it('counts ORDER events beside real orders', () => {
    const summaries = summarizeActivity([{ businessId: 'b1', kind: 'ORDER', count: 2 }], [
      { businessId: 'b1', count: 3 },
    ]);
    expect(summaries.get('b1')?.orders).toBe(5);
  });

  it('is empty for an empty week', () => {
    expect(summarizeActivity([], []).size).toBe(0);
  });
});

describe('sendWeeklyMerchantReports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.eventGroupBy.mockResolvedValue([]);
    mocks.orderGroupBy.mockResolvedValue([]);
    mocks.findManyBusiness.mockResolvedValue([]);
  });

  it('queries the last ISO week, half-open, for both events and orders', async () => {
    const now = new Date('2026-11-23T02:30:00Z');
    await sendWeeklyMerchantReports(now);

    const eventWhere = (mocks.eventGroupBy.mock.calls[0] as unknown as [{ where: { createdAt: { gte: Date; lt: Date } } }])[0]
      .where;
    expect(eventWhere.createdAt.gte.toISOString()).toBe('2026-11-15T20:30:00.000Z');
    expect(eventWhere.createdAt.lt.toISOString()).toBe('2026-11-22T20:30:00.000Z');

    const orderWhere = (mocks.orderGroupBy.mock.calls[0] as unknown as [{ where: { createdAt: { gte: Date } } }])[0]
      .where;
    expect(orderWhere.createdAt.gte.toISOString()).toBe('2026-11-15T20:30:00.000Z');
  });

  it('does nothing at all in a week with no activity', async () => {
    const result = await sendWeeklyMerchantReports(new Date('2026-11-23T02:30:00Z'));

    expect(result).toEqual({ businesses: 0, emailed: 0 });
    expect(mocks.findManyBusiness).not.toHaveBeenCalled();
    expect(mocks.sendEmailQuietly).not.toHaveBeenCalled();
  });

  it('emails the owner of an active business the week’s numbers', async () => {
    mocks.eventGroupBy.mockResolvedValue([
      { businessId: 'b1', kind: 'VIEW', _count: { _all: 12 } },
      { businessId: 'b1', kind: 'CALL', _count: { _all: 2 } },
    ]);
    mocks.findManyBusiness.mockResolvedValue([
      { id: 'b1', name: 'فروشگاه تست', owner: { email: 'owner@example.com', deletedAt: null } },
    ]);

    const result = await sendWeeklyMerchantReports(new Date('2026-11-23T02:30:00Z'));

    expect(result).toEqual({ businesses: 1, emailed: 1 });
    const message = mocks.sendEmailQuietly.mock.calls[0][0] as { to: string; subject: string; text: string };
    expect(message.to).toBe('owner@example.com');
    expect(message.subject).toContain('فروشگاه تست');
    expect(message.text).toContain('12');
    expect(message.text).toContain('2');
  });

  it('skips an owner whose account is gone or has no address', async () => {
    mocks.eventGroupBy.mockResolvedValue([{ businessId: 'b1', kind: 'VIEW', _count: { _all: 3 } }]);
    mocks.findManyBusiness.mockResolvedValue([
      { id: 'b1', name: 'x', owner: { email: 'gone@example.com', deletedAt: new Date() } },
    ]);

    const result = await sendWeeklyMerchantReports(new Date('2026-11-23T02:30:00Z'));

    expect(result).toEqual({ businesses: 1, emailed: 0 });
    expect(mocks.sendEmailQuietly).not.toHaveBeenCalled();
  });
});
