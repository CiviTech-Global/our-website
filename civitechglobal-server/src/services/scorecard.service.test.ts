import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The weekly scorecard (W8). What is pinned here:
 *
 *  - the null-not-zero contract: a number that cannot be computed is null
 *    (rendered "—"), and a real zero is never upgraded to null;
 *  - the week resolution (?week= date → the Tehran ISO week containing it,
 *    no date → the last complete week);
 *  - the money rules: BigInt amounts cross as decimal strings, all eight
 *    revenue streams are always present, revenue-per-active-business divides
 *    only when there is something to divide by;
 *  - getScorecard serves the frozen snapshot when one exists.
 *
 * Prisma is mocked (the merchant-report.test.ts pattern); the queries
 * themselves run against the real schema in the routes test.
 */

const mocks = vi.hoisted(() => ({
  businessCount: vi.fn(async (_args?: unknown): Promise<number> => 0),
  businessFindMany: vi.fn(async (): Promise<unknown[]> => []),
  eventGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  orderGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  insuranceCount: vi.fn(async (_args?: unknown): Promise<number> => 0),
  insuranceAggregate: vi.fn(async (): Promise<{ _sum: { commissionAmount: bigint | null } }> => ({
    _sum: { commissionAmount: null },
  })),
  projectRequestCount: vi.fn(async (_args?: unknown): Promise<number> => 0),
  proposalCount: vi.fn(async (): Promise<number> => 0),
  proposalFindMany: vi.fn(async (): Promise<unknown[]> => []),
  consultationCount: vi.fn(async (): Promise<number> => 0),
  userCount: vi.fn(async (): Promise<number> => 0),
  applicationCount: vi.fn(async (): Promise<number> => 0),
  bidCount: vi.fn(async (): Promise<number> => 0),
  revenueGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  ticketCount: vi.fn(async (): Promise<number> => 0),
  ticketFindMany: vi.fn(async (): Promise<unknown[]> => []),
  quotaGroupBy: vi.fn(async (): Promise<unknown[]> => []),
  subscriptionCount: vi.fn(async (): Promise<number> => 0),
  snapshotFindUnique: vi.fn(async (): Promise<unknown> => null),
  snapshotFindMany: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock('../config/database.js', () => ({
  prisma: {
    business: { count: mocks.businessCount, findMany: mocks.businessFindMany },
    businessEvent: { groupBy: mocks.eventGroupBy },
    order: { groupBy: mocks.orderGroupBy },
    insuranceRequest: { count: mocks.insuranceCount, aggregate: mocks.insuranceAggregate },
    projectRequest: { count: mocks.projectRequestCount },
    projectProposal: { count: mocks.proposalCount, findMany: mocks.proposalFindMany },
    consultationRequest: { count: mocks.consultationCount },
    user: { count: mocks.userCount },
    jobApplication: { count: mocks.applicationCount },
    projectBid: { count: mocks.bidCount },
    revenueEntry: { groupBy: mocks.revenueGroupBy },
    contactMessage: { count: mocks.ticketCount, findMany: mocks.ticketFindMany },
    planQuotaEvent: { groupBy: mocks.quotaGroupBy },
    planSubscription: { count: mocks.subscriptionCount },
    scorecardSnapshot: { findUnique: mocks.snapshotFindUnique, findMany: mocks.snapshotFindMany },
  },
}));

const { closeRate, computeScorecard, countSlaBreaches, getScorecard, median, resolveScorecardWeek, sumPipeline } =
  await import('./scorecard.service.js');

/** The Mon 16 → Mon 23 November 2026 week, Tehran (20:30 UTC boundaries). */
const WEEK = {
  start: new Date('2026-11-15T20:30:00.000Z'),
  end: new Date('2026-11-22T20:30:00.000Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  // clearAllMocks keeps implementations, so every mock is put back to its
  // "empty week" default here — otherwise one test's fixtures leak into the
  // next (mockResolvedValue survives the clear).
  mocks.businessCount.mockImplementation(async () => 0);
  mocks.businessFindMany.mockResolvedValue([]);
  mocks.eventGroupBy.mockResolvedValue([]);
  mocks.orderGroupBy.mockResolvedValue([]);
  mocks.insuranceCount.mockImplementation(async () => 0);
  mocks.insuranceAggregate.mockResolvedValue({ _sum: { commissionAmount: null } });
  mocks.projectRequestCount.mockImplementation(async () => 0);
  mocks.proposalCount.mockResolvedValue(0);
  mocks.proposalFindMany.mockResolvedValue([]);
  mocks.consultationCount.mockResolvedValue(0);
  mocks.userCount.mockResolvedValue(0);
  mocks.applicationCount.mockResolvedValue(0);
  mocks.bidCount.mockResolvedValue(0);
  mocks.revenueGroupBy.mockResolvedValue([]);
  mocks.ticketCount.mockResolvedValue(0);
  mocks.ticketFindMany.mockResolvedValue([]);
  mocks.quotaGroupBy.mockResolvedValue([]);
  mocks.subscriptionCount.mockResolvedValue(0);
  mocks.snapshotFindUnique.mockResolvedValue(null);
  mocks.snapshotFindMany.mockResolvedValue([]);
});

describe('resolveScorecardWeek', () => {
  it('returns the Tehran ISO week containing the given date', () => {
    for (const date of ['2026-11-16', '2026-11-18', '2026-11-22']) {
      const { start, end } = resolveScorecardWeek(date);
      expect(start.toISOString(), date).toBe('2026-11-15T20:30:00.000Z');
      expect(end.toISOString(), date).toBe('2026-11-22T20:30:00.000Z');
    }
  });

  it('defaults to the last complete week', () => {
    // Monday 2026-11-23 06:00 Tehran — the week that ended six hours earlier.
    const { start, end } = resolveScorecardWeek(undefined, new Date('2026-11-23T02:30:00Z'));
    expect(start.toISOString()).toBe('2026-11-15T20:30:00.000Z');
    expect(end.toISOString()).toBe('2026-11-22T20:30:00.000Z');
  });
});

describe('the pure helpers', () => {
  it('median: null for empty, middle for odd, mean of the middle two for even', () => {
    expect(median([])).toBeNull();
    expect(median([30])).toBe(30);
    expect(median([30, 10, 20])).toBe(20);
    expect(median([10, 20, 30, 41])).toBe(25);
  });

  it('closeRate: null when nothing was decided, never a fake zero', () => {
    expect(closeRate(0, 0)).toBeNull();
    expect(closeRate(2, 1)).toBe(0.6667);
    expect(closeRate(0, 3)).toBe(0);
  });

  it('countSlaBreaches: late answers and unanswered-past-due, nothing else', () => {
    const due = new Date('2026-11-18T10:00:00Z');
    const now = new Date('2026-11-23T00:00:00Z');
    expect(
      countSlaBreaches(
        [
          { slaDueAt: due, firstRespondedAt: new Date('2026-11-18T11:00:00Z') }, // late → breach
          { slaDueAt: due, firstRespondedAt: new Date('2026-11-18T09:00:00Z') }, // in time
          { slaDueAt: due, firstRespondedAt: null }, // past due, unanswered → breach
          { slaDueAt: new Date('2026-11-24T00:00:00Z'), firstRespondedAt: null }, // not due yet
          { slaDueAt: null, firstRespondedAt: null }, // no SLA clock
        ],
        now,
      ),
    ).toBe(2);
  });

  it('sumPipeline: null with no open proposals, per-leg null when unpriced', () => {
    expect(sumPipeline([])).toBeNull();
    expect(sumPipeline([{ priceMin: null, priceLikely: null, priceMax: null }])).toEqual({
      min: null,
      likely: null,
      max: null,
    });
    expect(
      sumPipeline([
        { priceMin: 100n, priceLikely: 150n, priceMax: 200n },
        { priceMin: null, priceLikely: 50n, priceMax: null },
      ]),
    ).toEqual({ min: '100', likely: '200', max: '200' });
  });
});

describe('computeScorecard', () => {
  it('computes the full payload from the week’s rows', async () => {
    const monday = new Date('2026-11-16T08:00:00Z');
    const plusHours = (h: number) => new Date(monday.getTime() + h * 3600_000);

    mocks.businessCount.mockImplementation(async (args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where;
      if (where.moderationStatus === 'PENDING_REVIEW') return 5;
      if (where.moderationStatus === 'APPROVED') return 2;
      return 3; // createdAt in week
    });
    mocks.businessFindMany.mockResolvedValue([
      { createdAt: monday, reviewedAt: plusHours(10) },
      { createdAt: monday, reviewedAt: plusHours(20) },
      { createdAt: monday, reviewedAt: plusHours(30) },
      { createdAt: monday, reviewedAt: null }, // never reviewed: ignored
    ]);
    mocks.eventGroupBy.mockResolvedValue([{ businessId: 'b1' }, { businessId: 'b2' }]);
    mocks.orderGroupBy.mockResolvedValue([{ businessId: 'b2' }, { businessId: 'b3' }]);

    mocks.projectRequestCount.mockImplementation(async (args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where;
      return where.businessId ? 2 : 4; // attached vs. all new
    });
    mocks.consultationCount.mockResolvedValue(1);

    mocks.insuranceCount.mockImplementation(async (args: unknown) => {
      const where = (args as { where: Record<string, unknown> }).where;
      if (where.policyExpiresAt) return 4;
      if (where.status === 'QUOTED') return 3;
      if (where.status === 'WON') return 2;
      if (where.status === 'LOST') return 1;
      return 6; // createdAt in week (with or without businessId filter)
    });
    mocks.insuranceAggregate.mockResolvedValue({ _sum: { commissionAmount: 450_000n } });

    mocks.userCount.mockResolvedValue(12);
    mocks.applicationCount.mockResolvedValue(30);
    mocks.bidCount.mockResolvedValue(8);

    mocks.proposalCount.mockResolvedValue(1);
    mocks.proposalFindMany.mockResolvedValue([{ priceMin: 100n, priceLikely: 150n, priceMax: 200n }]);

    mocks.revenueGroupBy.mockResolvedValue([
      { stream: 'SOFTWARE', _sum: { amount: 100n } },
      { stream: 'BOOST', _sum: { amount: 41n } },
    ]);

    mocks.ticketCount.mockResolvedValue(5);
    mocks.ticketFindMany.mockResolvedValue([
      { slaDueAt: plusHours(24), firstRespondedAt: plusHours(30) }, // breach
      { slaDueAt: plusHours(24), firstRespondedAt: plusHours(12) },
    ]);

    mocks.quotaGroupBy.mockResolvedValue([{ featureKey: 'market.products', _count: { _all: 4 } }]);
    mocks.subscriptionCount.mockResolvedValue(7);

    const numbers = await computeScorecard(WEEK, new Date('2026-11-23T00:00:00Z'));

    expect(numbers.businesses).toEqual({
      newThisWeek: 3,
      pendingReview: 5,
      approvedThisWeek: 2,
      activeThisWeek: 3, // b1, b2, b3 — the union, not the sum
      medianReviewTurnaroundHours: 20,
    });
    expect(numbers.crossSell).toEqual({ insurance: 6, projects: 2, consultations: 1 });
    expect(numbers.users).toEqual({ newThisWeek: 12, jobApplications: 30, bids: 8 });
    expect(numbers.insurance).toEqual({
      newRequests: 6,
      quoted: 3,
      won: 2,
      lost: 1,
      closeRate: 0.6667,
      commissionIrt: '450000',
      renewalsDueNext30Days: 4,
    });
    expect(numbers.software).toEqual({
      newRequests: 4,
      proposalsSent: 1,
      pipelineValueIrt: { min: '100', likely: '150', max: '200' },
    });
    expect(numbers.money.totalRevenueIrt).toBe('141');
    expect(numbers.money.revenuePerActiveBusinessIrt).toBe('47'); // 141 / 3, integer
    expect(numbers.money.revenueByStreamIrt.SOFTWARE).toBe('100');
    expect(numbers.money.revenueByStreamIrt.INSURANCE_COMMISSION).toBe('0');
    expect(Object.keys(numbers.money.revenueByStreamIrt)).toHaveLength(8);
    expect(numbers.service).toEqual({ ticketsOpened: 5, slaBreached: 1 });
    expect(numbers.plans).toEqual({
      quotaEventsByFeature: { 'market.products': 4 },
      activeSubscriptions: 7,
    });
  });

  it('an empty week yields nulls where uncomputable and true zeros elsewhere', async () => {
    const numbers = await computeScorecard(WEEK, new Date('2026-11-23T00:00:00Z'));

    expect(numbers.businesses.medianReviewTurnaroundHours).toBeNull();
    expect(numbers.businesses.newThisWeek).toBe(0);
    expect(numbers.insurance.closeRate).toBeNull();
    expect(numbers.insurance.commissionIrt).toBe('0');
    expect(numbers.software.pipelineValueIrt).toBeNull();
    expect(numbers.money.revenuePerActiveBusinessIrt).toBeNull();
    expect(numbers.money.totalRevenueIrt).toBe('0');
    expect(numbers.money.revenueByStreamIrt.BOOST).toBe('0');
    expect(numbers.plans.quotaEventsByFeature).toEqual({});
  });

  it('scopes the week half-open, Monday 00:00 Tehran to the next', async () => {
    await computeScorecard(WEEK);

    const businessWhere = (mocks.businessCount.mock.calls[0] as unknown as [{ where: { createdAt: { gte: Date; lt: Date } } }])[0]
      .where;
    expect(businessWhere.createdAt.gte.toISOString()).toBe('2026-11-15T20:30:00.000Z');
    expect(businessWhere.createdAt.lt.toISOString()).toBe('2026-11-22T20:30:00.000Z');

    const renewalWhere = (
      mocks.insuranceCount.mock.calls.map((c) => (c as unknown as [{ where: Record<string, unknown> }])[0]).find(
        (args) => args.where.policyExpiresAt,
      ) as { where: { policyExpiresAt: { gte: Date; lt: Date } } }
    ).where;
    expect(renewalWhere.policyExpiresAt.gte.toISOString()).toBe('2026-11-22T20:30:00.000Z');
    expect(renewalWhere.policyExpiresAt.lt.toISOString()).toBe('2026-12-22T20:30:00.000Z');
  });
});

describe('getScorecard', () => {
  it('serves the frozen snapshot when one exists for the week', async () => {
    const frozen = { businesses: { newThisWeek: 99 } };
    mocks.snapshotFindUnique.mockResolvedValue({ weekStart: WEEK.start, numbers: frozen });
    mocks.snapshotFindMany.mockResolvedValue([{ weekStart: WEEK.start }]);

    const result = await getScorecard('2026-11-18');

    expect(result.source).toBe('snapshot');
    expect(result.numbers).toEqual(frozen);
    expect(result.week).toEqual({
      start: '2026-11-15T20:30:00.000Z',
      end: '2026-11-22T20:30:00.000Z',
    });
    expect(result.snapshots).toEqual([{ weekStart: '2026-11-15T20:30:00.000Z' }]);
    // Frozen history: the tables are not consulted for the numbers.
    expect(mocks.businessCount).not.toHaveBeenCalled();
  });

  it('computes live when the week has no snapshot yet', async () => {
    const result = await getScorecard('2026-11-18');

    expect(result.source).toBe('live');
    expect(result.numbers.businesses.newThisWeek).toBe(0);
    expect(mocks.businessCount).toHaveBeenCalled();
  });
});
