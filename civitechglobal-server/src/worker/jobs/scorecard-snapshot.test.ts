import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The weekly scorecard snapshot job (W8). What is pinned: it computes the
 * week that just closed (Tehran ISO week), stores it as ONE row per week via
 * upsert keyed on weekStart — a re-run refreshes, never duplicates or fails
 * on the unique index — and the stored payload is the computed numbers.
 */

const mocks = vi.hoisted(() => ({
  upsert: vi.fn(async (_args?: unknown): Promise<{ id: string }> => ({ id: 'snap1' })),
  computeScorecard: vi.fn(async (): Promise<Record<string, unknown>> => ({ businesses: { newThisWeek: 3 } })),
}));

vi.mock('../../config/database.js', () => ({
  prisma: { scorecardSnapshot: { upsert: mocks.upsert } },
}));
vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../../services/scorecard.service.js', () => ({
  computeScorecard: mocks.computeScorecard,
}));

const { takeWeeklyScorecardSnapshot } = await import('./scorecard-snapshot.js');

/** The scheduled slot: Monday 2026-11-23 00:05 Tehran = Sunday 20:35 UTC. */
const RUN_AT = new Date('2026-11-22T20:35:00.000Z');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('takeWeeklyScorecardSnapshot', () => {
  it('computes the week that just closed and upserts it by weekStart', async () => {
    const result = await takeWeeklyScorecardSnapshot(RUN_AT);

    expect(result.weekStart.toISOString()).toBe('2026-11-15T20:30:00.000Z');

    const [week, computedAt] = mocks.computeScorecard.mock.calls[0] as unknown as [
      { start: Date; end: Date },
      Date,
    ];
    expect(week.start.toISOString()).toBe('2026-11-15T20:30:00.000Z');
    expect(week.end.toISOString()).toBe('2026-11-22T20:30:00.000Z');
    expect(computedAt).toEqual(RUN_AT);

    const args = mocks.upsert.mock.calls[0][0] as {
      where: { weekStart: Date };
      create: { weekStart: Date; numbers: unknown };
      update: { numbers: unknown };
    };
    expect(args.where.weekStart.toISOString()).toBe('2026-11-15T20:30:00.000Z');
    expect(args.create.numbers).toEqual({ businesses: { newThisWeek: 3 } });
    expect(args.update.numbers).toEqual(args.create.numbers);
  });

  it('is idempotent: a re-run upserts the same row instead of colliding', async () => {
    await takeWeeklyScorecardSnapshot(RUN_AT);
    await takeWeeklyScorecardSnapshot(new Date('2026-11-22T21:00:00.000Z')); // retried 25 min later

    expect(mocks.upsert).toHaveBeenCalledTimes(2);
    const first = (mocks.upsert.mock.calls[0][0] as { where: { weekStart: Date } }).where.weekStart;
    const second = (mocks.upsert.mock.calls[1][0] as { where: { weekStart: Date } }).where.weekStart;
    expect(second.toISOString()).toBe(first.toISOString());
  });
});
