import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The sweep is a skeleton on purpose: read-only, one count, one log line.
 * What is worth pinning down is the query — PENDING only, older than the
 * cutoff — because widening it by accident is how a "harmless" housekeeping
 * job starts touching live payments.
 */

const mocks = vi.hoisted(() => ({
  count: vi.fn(async () => 7),
}));

vi.mock('../../config/database.js', () => ({
  prisma: { paymentIntent: { count: mocks.count } },
}));
vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { sweepStalePendingPayments, STALE_AFTER_MINUTES } = await import('./stale-payments.js');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.count.mockResolvedValue(7);
});

describe('sweepStalePendingPayments', () => {
  it('counts only PENDING intents older than the cutoff, and nothing else', async () => {
    const before = Date.now();
    const result = await sweepStalePendingPayments();

    expect(result).toEqual({ stalePending: 7 });
    expect(mocks.count).toHaveBeenCalledOnce();

    const where = (mocks.count.mock.calls[0] as unknown as [{ where: { status: string; createdAt: { lt: Date } } }])[0]
      .where;
    expect(where.status).toBe('PENDING');
    const cutoffMs = where.createdAt.lt.getTime();
    expect(cutoffMs).toBeLessThanOrEqual(before - STALE_AFTER_MINUTES * 60_000 + 1000);
    expect(cutoffMs).toBeGreaterThan(before - (STALE_AFTER_MINUTES + 1) * 60_000);
  });
});
