import { useQuery } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { RevenueStream } from '@/api/revenue';

/**
 * The weekly scorecard (W8) — the one screen the Monday review runs from.
 *
 * Every leaf of `numbers` is a real value or null, and null means "—": a
 * metric with nothing behind it (no decided insurance leads, no open
 * proposals) is unknown, and rendering it as 0 would be a fake zero. Money is
 * IRT minor units as decimal strings, as everywhere else.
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
    /** won / (won + lost), 0..1; null when nothing was decided. */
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

export interface ScorecardResponse {
  /** The ISO week (Monday 00:00 Tehran → next Monday) the numbers describe. */
  week: { start: string; end: string };
  /** 'snapshot' when the worker froze this week; 'live' when computed on read. */
  source: 'snapshot' | 'live';
  numbers: ScorecardNumbers;
  /** The weeks a snapshot exists for, for navigation. */
  snapshots: { weekStart: string }[];
}

/**
 * One week's scorecard. `week` is any calendar date (YYYY-MM-DD); the server
 * resolves the Tehran ISO week containing it. No-store on the server, and no
 * long staleTime here either: a live week's numbers move as data lands.
 */
export function useScorecard(week: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'scorecard', week ?? 'current'],
    queryFn: async () => {
      const res = await api.get<ScorecardResponse>('/admin/scorecard', {
        params: { week },
      });
      return res.data;
    },
    placeholderData: (prev) => prev,
    staleTime: 30_000,
    retry: false,
  });
}
