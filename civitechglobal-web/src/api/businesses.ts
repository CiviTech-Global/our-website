import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { ListingState, ModerationStatus } from '@/types/marketplace';

/**
 * The shared Business record, staff side: one merchant's whole footprint —
 * the record, the team, and per-module counts with their five most recent
 * rows. The module queues remain where full lists live; this is the "what
 * does this merchant look like" screen.
 */

export type BusinessMemberRole = 'OWNER' | 'MANAGER' | 'STAFF';

export interface BusinessUserRef {
  id: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  email: string;
}

export interface BusinessMember {
  id: string;
  userId: string;
  role: BusinessMemberRole;
  createdAt: string;
  user: BusinessUserRef;
}

export interface BusinessRecord {
  id: string;
  code: string;
  slug: string;
  name: string;
  summary: string;
  industry: string | null;
  province: string | null;
  city: string | null;
  moderationStatus: ModerationStatus;
  state: ListingState;
  owner: BusinessUserRef;
  businessCategory: { id: string; name: string; slug: string } | null;
}

/** A recent row as each module serialises it; the fields differ per module. */
export interface ModuleRecentItem {
  id: string;
  code?: string;
  slug?: string;
  trackingCode?: string;
  title?: string;
  name?: string;
  fullName?: string;
  subject?: string | null;
  topic?: string | null;
  status?: string;
  moderationStatus?: string;
  state?: string;
  hidden?: boolean;
  createdAt: string;
}

export interface ModuleSlice {
  count: number;
  recent: ModuleRecentItem[];
}

export interface BusinessOverview {
  business: BusinessRecord;
  members: BusinessMember[];
  modules: {
    jobPosts: ModuleSlice;
    freelanceProjects: ModuleSlice;
    insuranceRequests: ModuleSlice;
    projectRequests: ModuleSlice;
    consultationRequests: ModuleSlice;
    services: ModuleSlice;
    contactMessages: ModuleSlice;
    companies: ModuleSlice;
  };
}

const keys = {
  overview: (id: string) => ['businesses', 'admin', id, 'overview'] as const,
};

export function useBusinessOverview(id: string | undefined) {
  return useQuery({
    queryKey: keys.overview(id ?? ''),
    queryFn: async () => {
      const res = await api.get<BusinessOverview>(`/businesses/admin/${id}/overview`);
      return res.data;
    },
    enabled: Boolean(id),
    retry: false,
  });
}

export function useAddBusinessMember(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { userId: string; role: BusinessMemberRole }) => {
      const res = await api.post<BusinessMember>(`/businesses/admin/${businessId}/members`, input);
      return res.data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.overview(businessId) }),
  });
}

export function useRemoveBusinessMember(businessId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      await api.delete(`/businesses/admin/${businessId}/members/${userId}`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.overview(businessId) }),
  });
}
