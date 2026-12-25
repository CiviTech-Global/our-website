import type { RevenueStream } from '@prisma/client';
import { prisma } from '../config/database.js';
import { isoWeekRangeContaining, lastIsoWeekRange, type WeekRange } from '../utils/iso-week.js';

/**
 * The weekly scorecard (W8) — the ~15 numbers of
 * business-systems/09-scorecard-and-operating-rhythm.md §1, computed for one
 * ISO week (Monday 00:00 → Monday 00:00, Tehran time).
 *
 * THE PAYLOAD CONTRACT — the web screen and the app render this generically:
 *
 *   Every number is either a real value or `null`. Null means "cannot be
 *   computed" and renders as "—"; it is NEVER a stand-in for zero, and a real
 *   zero is never upgraded to null. Money is IRT minor units as decimal
 *   strings (BigInt does not survive JSON). Counts are plain numbers.
 *
 *   businesses.newThisWeek                  count of Business.createdAt in week
 *   businesses.pendingReview                PENDING_REVIEW queue size right now
 *                                           (point-in-time, not week-scoped)
 *   businesses.approvedThisWeek             reviewedAt in week AND status APPROVED
 *   businesses.activeThisWeek               distinct businesses with ≥1
 *                                           BusinessEvent or Order that week
 *   businesses.medianReviewTurnaroundHours  median(createdAt → reviewedAt) over
 *                                           businesses reviewed that week;
 *                                           null when nobody was reviewed
 *   crossSell.{insurance,projects,consultations}
 *                                           requests created that week with a
 *                                           businessId attached (the "attach" rate)
 *   users.newThisWeek                       User.createdAt in week (not deleted)
 *   users.jobApplications                   JobApplication.createdAt in week
 *   users.bids                              ProjectBid.createdAt in week
 *   insurance.newRequests                   InsuranceRequest.createdAt in week
 *   insurance.quoted / won / lost           statusChangedAt in week with that
 *                                           status (null statusChangedAt rows —
 *                                           pre-W4 — are invisible to this)
 *   insurance.closeRate                     won / (won + lost), 4 decimals;
 *                                           null when nothing was decided
 *   insurance.commissionIrt                 Σ commissionAmount of requests won
 *                                           that week; '0' when none
 *   insurance.renewalsDueNext30Days         WON policies with policyExpiresAt in
 *                                           [weekEnd, weekEnd + 30d)
 *   software.newRequests                    ProjectRequest.createdAt in week
 *   software.proposalsSent                  ProjectProposal.sentAt in week
 *   software.pipelineValueIrt               Σ price{Min,Likely,Max} over proposals
 *                                           currently SENT (awaiting the client);
 *                                           each component null when every open
 *                                           proposal left it unset; the whole
 *                                           object null when no proposal is open
 *   money.revenueByStreamIrt                Σ RevenueEntry.amount by stream over
 *                                           occurredAt in week; all 8 streams
 *                                           present, '0' when a stream earned
 *                                           nothing (a true zero)
 *   money.totalRevenueIrt                   Σ across streams
 *   money.revenuePerActiveBusinessIrt       total / activeThisWeek (integer
 *                                           division); null when no business
 *                                           was active
 *   service.ticketsOpened                   ContactMessage.createdAt in week
 *   service.slaBreached                     of those with an SLA clock: answered
 *                                           after slaDueAt, or still unanswered
 *                                           past slaDueAt at computation time
 *   plans.quotaEventsByFeature              PlanQuotaEvent count by featureKey
 *                                           that week (the limit-hit signal)
 *   plans.activeSubscriptions               ACTIVE PlanSubscriptions right now
 *                                           (point-in-time)
 */

export interface ScorecardNumbers {
  businesses: {
    newThisWeek: number;
    pendingReview: number;
    approvedThisWeek: number;
    activeThisWeek: number;
    medianReviewTurnaroundHours: number | null;
  };
  crossSell: {
    insurance: number;
    projects: number;
    consultations: number;
  };
  users: {
    newThisWeek: number;
    jobApplications: number;
    bids: number;
  };
  insurance: {
    newRequests: number;
    quoted: number;
    won: number;
    lost: number;
    closeRate: number | null;
    commissionIrt: string;
    renewalsDueNext30Days: number;
  };
  software: {
    newRequests: number;
    proposalsSent: number;
    pipelineValueIrt: { min: string | null; likely: string | null; max: string | null } | null;
  };
  money: {
    revenueByStreamIrt: Record<RevenueStream, string>;
    totalRevenueIrt: string;
    revenuePerActiveBusinessIrt: string | null;
  };
  service: {
    ticketsOpened: number;
    slaBreached: number;
  };
  plans: {
    quotaEventsByFeature: Record<string, number>;
    activeSubscriptions: number;
  };
}

const ALL_STREAMS: RevenueStream[] = [
  'BUSINESS_PLAN',
  'USER_PLAN',
  'MARKETPLACE_COMMISSION',
  'CONSULTATION_COMMISSION',
  'FREELANCE_FEE',
  'BOOST',
  'INSURANCE_COMMISSION',
  'SOFTWARE',
  'TRAINING',
];

const RENEWAL_HORIZON_MS = 30 * 24 * 60 * 60 * 1000;

/** Median of a list of numbers, one decimal; null for an empty list. Pure. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(value * 10) / 10;
}

/** won / (won + lost), 4 decimals; null when nothing was decided. Pure. */
export function closeRate(won: number, lost: number): number | null {
  const decided = won + lost;
  if (decided === 0) return null;
  return Math.round((won / decided) * 10000) / 10000;
}

export interface SlaTicket {
  slaDueAt: Date | null;
  firstRespondedAt: Date | null;
}

/**
 * Tickets that missed their SLA clock: answered after it, or still
 * unanswered past it at `computedAt`. Tickets without a clock are ignored.
 * Pure, so the rule is testable without a database.
 */
export function countSlaBreaches(tickets: SlaTicket[], computedAt: Date): number {
  let breached = 0;
  for (const ticket of tickets) {
    if (!ticket.slaDueAt) continue;
    if (ticket.firstRespondedAt) {
      if (ticket.firstRespondedAt.getTime() > ticket.slaDueAt.getTime()) breached += 1;
    } else if (ticket.slaDueAt.getTime() < computedAt.getTime()) {
      breached += 1;
    }
  }
  return breached;
}

export interface PipelineProposal {
  priceMin: bigint | null;
  priceLikely: bigint | null;
  priceMax: bigint | null;
}

/**
 * The value of the open pipeline. Null when nothing is open; per component,
 * null when no open proposal priced that leg — a sum of nulls reported as
 * '0' would be a fake zero. Pure.
 */
export function sumPipeline(
  proposals: PipelineProposal[],
): { min: string | null; likely: string | null; max: string | null } | null {
  if (proposals.length === 0) return null;
  const sum = (pick: (p: PipelineProposal) => bigint | null): string | null => {
    let total = 0n;
    let seen = false;
    for (const proposal of proposals) {
      const value = pick(proposal);
      if (value !== null) {
        total += value;
        seen = true;
      }
    }
    return seen ? total.toString() : null;
  };
  return {
    min: sum((p) => p.priceMin),
    likely: sum((p) => p.priceLikely),
    max: sum((p) => p.priceMax),
  };
}

/**
 * The week a `?week=YYYY-MM-DD` parameter asks for: the ISO week (Tehran)
 * containing that calendar date. No parameter means the last complete week.
 */
export function resolveScorecardWeek(week?: string, now = new Date()): WeekRange {
  if (!week) return lastIsoWeekRange(now);
  // Noon UTC lands on the same calendar day in Tehran (+03:30), so the
  // containing-week lookup cannot slip across midnight either way.
  const [year, month, day] = week.split('-').map(Number);
  return isoWeekRangeContaining(new Date(Date.UTC(year, month - 1, day, 12)));
}

/** The numbers of one week, live from the tables. */
export async function computeScorecard(week: WeekRange, computedAt = new Date()): Promise<ScorecardNumbers> {
  const window = { gte: week.start, lt: week.end };

  const [
    newBusinesses,
    pendingReview,
    approvedThisWeek,
    reviewedBusinesses,
    eventBusinesses,
    orderBusinesses,
    attachedInsurance,
    attachedProjects,
    attachedConsultations,
    newUsers,
    jobApplications,
    bids,
    newInsurance,
    quoted,
    won,
    lost,
    commission,
    renewalsDue,
    newProjectRequests,
    proposalsSent,
    openProposals,
    revenueByStream,
    ticketsOpened,
    slaTickets,
    quotaEvents,
    activeSubscriptions,
  ] = await Promise.all([
    prisma.business.count({ where: { createdAt: window } }),
    prisma.business.count({ where: { moderationStatus: 'PENDING_REVIEW' } }),
    prisma.business.count({ where: { moderationStatus: 'APPROVED', reviewedAt: window } }),
    prisma.business.findMany({
      where: { reviewedAt: window },
      select: { createdAt: true, reviewedAt: true },
    }),
    prisma.businessEvent.groupBy({ by: ['businessId'], where: { createdAt: window } }),
    prisma.order.groupBy({ by: ['businessId'], where: { createdAt: window } }),

    prisma.insuranceRequest.count({ where: { businessId: { not: null }, createdAt: window } }),
    prisma.projectRequest.count({ where: { businessId: { not: null }, createdAt: window } }),
    prisma.consultationRequest.count({ where: { businessId: { not: null }, createdAt: window } }),

    prisma.user.count({ where: { deletedAt: null, createdAt: window } }),
    prisma.jobApplication.count({ where: { createdAt: window } }),
    prisma.projectBid.count({ where: { createdAt: window } }),

    prisma.insuranceRequest.count({ where: { createdAt: window } }),
    prisma.insuranceRequest.count({ where: { status: 'QUOTED', statusChangedAt: window } }),
    prisma.insuranceRequest.count({ where: { status: 'WON', statusChangedAt: window } }),
    prisma.insuranceRequest.count({ where: { status: 'LOST', statusChangedAt: window } }),
    prisma.insuranceRequest.aggregate({
      where: { status: 'WON', statusChangedAt: window },
      _sum: { commissionAmount: true },
    }),
    prisma.insuranceRequest.count({
      where: {
        status: 'WON',
        policyExpiresAt: { gte: week.end, lt: new Date(week.end.getTime() + RENEWAL_HORIZON_MS) },
      },
    }),

    prisma.projectRequest.count({ where: { createdAt: window } }),
    prisma.projectProposal.count({ where: { sentAt: window } }),
    prisma.projectProposal.findMany({
      where: { status: 'SENT' },
      select: { priceMin: true, priceLikely: true, priceMax: true },
    }),

    prisma.revenueEntry.groupBy({ by: ['stream'], where: { occurredAt: window }, _sum: { amount: true } }),

    prisma.contactMessage.count({ where: { createdAt: window } }),
    prisma.contactMessage.findMany({
      where: { createdAt: window, slaDueAt: { not: null } },
      select: { slaDueAt: true, firstRespondedAt: true },
    }),

    prisma.planQuotaEvent.groupBy({ by: ['featureKey'], where: { createdAt: window }, _count: { _all: true } }),
    prisma.planSubscription.count({ where: { status: 'ACTIVE' } }),
  ]);

  const activeThisWeek = new Set<string>([
    ...eventBusinesses.map((row) => row.businessId),
    ...orderBusinesses.map((row) => row.businessId),
  ]).size;

  const turnaroundHours = reviewedBusinesses
    .filter((row) => row.reviewedAt !== null && row.reviewedAt.getTime() >= row.createdAt.getTime())
    .map((row) => (row.reviewedAt!.getTime() - row.createdAt.getTime()) / (60 * 60 * 1000));

  const byStream = Object.fromEntries(ALL_STREAMS.map((stream) => [stream, '0'])) as Record<RevenueStream, string>;
  let totalRevenue = 0n;
  for (const row of revenueByStream) {
    const amount = row._sum.amount ?? 0n;
    byStream[row.stream] = amount.toString();
    totalRevenue += amount;
  }

  return {
    businesses: {
      newThisWeek: newBusinesses,
      pendingReview,
      approvedThisWeek,
      activeThisWeek,
      medianReviewTurnaroundHours: median(turnaroundHours),
    },
    crossSell: {
      insurance: attachedInsurance,
      projects: attachedProjects,
      consultations: attachedConsultations,
    },
    users: {
      newThisWeek: newUsers,
      jobApplications,
      bids,
    },
    insurance: {
      newRequests: newInsurance,
      quoted,
      won,
      lost,
      closeRate: closeRate(won, lost),
      commissionIrt: (commission._sum.commissionAmount ?? 0n).toString(),
      renewalsDueNext30Days: renewalsDue,
    },
    software: {
      newRequests: newProjectRequests,
      proposalsSent,
      pipelineValueIrt: sumPipeline(openProposals),
    },
    money: {
      revenueByStreamIrt: byStream,
      totalRevenueIrt: totalRevenue.toString(),
      revenuePerActiveBusinessIrt: activeThisWeek > 0 ? (totalRevenue / BigInt(activeThisWeek)).toString() : null,
    },
    service: {
      ticketsOpened,
      slaBreached: countSlaBreaches(slaTickets, computedAt),
    },
    plans: {
      quotaEventsByFeature: Object.fromEntries(quotaEvents.map((row) => [row.featureKey, row._count._all])),
      activeSubscriptions,
    },
  };
}

export interface ScorecardResponse {
  /** The ISO week the numbers describe (Monday 00:00 → next Monday, Tehran, in UTC). */
  week: { start: string; end: string };
  /**
   * 'snapshot' when a frozen ScorecardSnapshot row exists for the week —
   * history never changes once taken; 'live' when computed from the tables
   * on the spot (the current or an unsnapshotted week).
   */
  source: 'snapshot' | 'live';
  numbers: ScorecardNumbers;
  /** Stored snapshot weeks, newest first, for the screen's week navigation. */
  snapshots: Array<{ weekStart: string }>;
}

/** How many stored weeks the endpoint offers for navigation. */
const SNAPSHOT_NAV_COUNT = 12;

/**
 * What GET /api/v1/admin/scorecard answers: the requested week's numbers —
 * the frozen snapshot when one exists, a live computation otherwise — plus
 * the list of weeks that have snapshots.
 */
export async function getScorecard(week?: string, now = new Date()): Promise<ScorecardResponse> {
  const range = resolveScorecardWeek(week, now);

  const [snapshot, storedWeeks] = await Promise.all([
    prisma.scorecardSnapshot.findUnique({ where: { weekStart: range.start } }),
    prisma.scorecardSnapshot.findMany({
      orderBy: { weekStart: 'desc' },
      take: SNAPSHOT_NAV_COUNT,
      select: { weekStart: true },
    }),
  ]);

  const numbers = snapshot
    ? (snapshot.numbers as unknown as ScorecardNumbers)
    : await computeScorecard(range, now);

  return {
    week: { start: range.start.toISOString(), end: range.end.toISOString() },
    source: snapshot ? 'snapshot' : 'live',
    numbers,
    snapshots: storedWeeks.map((row) => ({ weekStart: row.weekStart.toISOString() })),
  };
}
