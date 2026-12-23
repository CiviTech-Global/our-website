import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { Paged } from '@/types/api';

/**
 * The staff revenue record and the books (W6). Money is IRT minor units as
 * digit strings, exactly as the payments endpoints speak it.
 */

export const REVENUE_STREAMS = [
  'BUSINESS_PLAN',
  'USER_PLAN',
  'MARKETPLACE_COMMISSION',
  'CONSULTATION_COMMISSION',
  'FREELANCE_FEE',
  'BOOST',
  'INSURANCE_COMMISSION',
  'SOFTWARE',
  'TRAINING',
] as const;

export type RevenueStream = (typeof REVENUE_STREAMS)[number];

export interface RevenueEntry {
  id: string;
  stream: RevenueStream;
  amount: string;
  source: string;
  description: string | null;
  occurredAt: string;
  createdAt: string;
  business: { id: string; name: string } | null;
  userName: string | null;
  recordedBy: string | null;
}

export type RevenueList = Paged<RevenueEntry> & {
  totals: { amount: string; byStream: { stream: RevenueStream; amount: string }[] };
};

export interface RevenueQuery {
  page: number;
  pageSize: number;
  stream?: RevenueStream;
  businessId?: string;
  /** YYYY-MM-DD; the server reads them as instants. */
  from?: string;
  to?: string;
}

export function useRevenueList(query: RevenueQuery) {
  return useQuery({
    queryKey: ['billing', 'revenue', query],
    queryFn: async () => {
      const res = await api.get<RevenueList>('/billing/admin/revenue', { params: { ...query } });
      return res.data;
    },
    placeholderData: (prev) => prev,
  });
}

export interface RecordRevenueInput {
  stream: RevenueStream;
  /** IRT minor units, digits only. */
  amount: string;
  businessId?: string;
  userId?: string;
  source?: string;
  description?: string;
  occurredAt?: string;
}

export function useRecordRevenue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: RecordRevenueInput) => {
      const res = await api.post<RevenueEntry>('/billing/admin/revenue', input);
      return res.data;
    },
    onSuccess: () => {
      // A new entry moves the list, its totals AND the trial balance.
      qc.invalidateQueries({ queryKey: ['billing', 'revenue'] });
      qc.invalidateQueries({ queryKey: ['billing', 'trial-balance'] });
    },
  });
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'REVENUE' | 'EQUITY';
  debits: string;
  credits: string;
  balance: string;
}

export interface TrialBalance {
  accounts: TrialBalanceRow[];
  totalDebits: string;
  totalCredits: string;
  balanced: boolean;
}

export function useTrialBalance() {
  return useQuery({
    queryKey: ['billing', 'trial-balance'],
    queryFn: async () => {
      const res = await api.get<TrialBalance>('/billing/admin/ledger/trial-balance');
      return res.data;
    },
    placeholderData: (prev) => prev,
  });
}
