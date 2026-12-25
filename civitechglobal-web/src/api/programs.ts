import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { Paged } from '@/types/api';

/** Courses, internships, projects and workshops, and registering in them. */

export const PROGRAM_KINDS = ['COURSE', 'INTERNSHIP', 'PROJECT', 'WORKSHOP', 'OTHER'] as const;
export const PROGRAM_FORMATS = ['ONLINE', 'IN_PERSON', 'HYBRID'] as const;
export const PROGRAM_STATUSES = ['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED'] as const;
export const ENROLLMENT_STATUSES = ['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED'] as const;

export type ProgramKind = (typeof PROGRAM_KINDS)[number];
export type ProgramFormat = (typeof PROGRAM_FORMATS)[number];
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number];
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

interface ProgramFacts {
  id: string;
  slug: string;
  kind: ProgramKind;
  format: ProgramFormat;
  status: ProgramStatus;
  title: string;
  summary: string;
  instructor: string | null;
  location: string | null;
  schedule: string | null;
  startsAt: string | null;
  endsAt: string | null;
  registrationClosesAt: string | null;
  capacity: number | null;
}

export interface ProgramCard extends ProgramFacts {
  /** Whole Toman, digits only. "0" is free. */
  price: string;
  coverUrl: string | null;
  /** Null when there is no limit. */
  seatsLeft: number | null;
  canRegister: boolean;
}

export interface ProgramDetail extends ProgramCard {
  description: string | null;
}

export interface AdminProgram extends ProgramDetail {
  seatsTaken: number;
  enrollmentCount: number;
}

interface EnrollmentState {
  id: string;
  status: EnrollmentStatus;
  /** Awaiting a payment that can no longer be made; the seat is gone. */
  lapsed: boolean;
  payCode: string | null;
  payBefore: string | null;
  paid: boolean;
  price: string;
  createdAt: string;
}

export interface MyEnrollment extends EnrollmentState {
  program: ProgramFacts;
}

export interface AdminEnrollment extends EnrollmentState {
  fullName: string;
  phone: string;
  note: string | null;
  email: string;
  payUrl: string | null;
}

export function usePrograms(query: { kind?: string; page: number }) {
  return useQuery({
    queryKey: ['programs', 'public', query],
    queryFn: async () => (await api.get<Paged<ProgramCard>>('/programs', { params: { ...query } })).data,
  });
}

export function useProgram(slug: string) {
  return useQuery({
    queryKey: ['programs', 'one', slug],
    queryFn: async () => (await api.get<ProgramDetail>(`/programs/${encodeURIComponent(slug)}`)).data,
    retry: false,
  });
}

export function useMyEnrollments(enabled = true) {
  return useQuery({
    queryKey: ['programs', 'mine'],
    queryFn: async () => (await api.get<MyEnrollment[]>('/programs/me/enrollments')).data,
    enabled,
  });
}

function useProgramMutation<TInput, TResult>(run: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['programs'] }),
  });
}

export function useEnroll(slug: string) {
  return useProgramMutation(
    async (input: { fullName: string; phone: string; note?: string }) =>
      (
        await api.post<{ status: EnrollmentStatus; payCode: string | null }>(
          `/programs/${encodeURIComponent(slug)}/enroll`,
          input,
        )
      ).data,
  );
}

export function useCancelMyEnrollment() {
  return useProgramMutation(async (id: string) => {
    await api.post(`/programs/me/enrollments/${id}/cancel`);
  });
}

// --- Staff ------------------------------------------------------------------

export interface ProgramPayload {
  kind: ProgramKind;
  format: ProgramFormat;
  status: ProgramStatus;
  title: string;
  summary: string;
  description: string;
  instructor: string;
  location: string;
  schedule: string;
  startsAt: string;
  endsAt: string;
  registrationClosesAt: string;
  price: string;
  capacity: number | null;
}

export function useAdminPrograms(query: { search?: string; kind?: string; status?: string; page: number; pageSize: number }) {
  return useQuery({
    queryKey: ['programs', 'admin', query],
    queryFn: async () => (await api.get<Paged<AdminProgram>>('/programs/admin', { params: { ...query } })).data,
  });
}

export function useSaveProgram() {
  return useProgramMutation(
    async (input: { id?: string; payload: ProgramPayload; cover: File | null; onProgress?: (percent: number) => void }) => {
      const form = new FormData();
      form.append('payload', JSON.stringify(input.payload));
      if (input.cover) form.append('cover', input.cover);
      const options = { onProgress: input.onProgress };
      if (input.id) await api.upload('PATCH', `/programs/admin/${input.id}`, form, options);
      else await api.upload('POST', '/programs/admin', form, options);
    },
  );
}

export function useDeleteProgram() {
  return useProgramMutation(async (id: string) => {
    await api.delete(`/programs/admin/${id}`);
  });
}

export function useProgramEnrollments(programId: string, query: { search?: string; page: number }) {
  return useQuery({
    queryKey: ['programs', 'enrollments', programId, query],
    queryFn: async () =>
      (await api.get<Paged<AdminEnrollment>>(`/programs/admin/${programId}/enrollments`, { params: { ...query } })).data,
  });
}

export function useDecideEnrollment() {
  return useProgramMutation(async (input: { id: string; status: 'CONFIRMED' | 'CANCELLED' }) => {
    await api.patch(`/programs/admin/enrollments/${input.id}`, { status: input.status });
  });
}
