import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { Paged } from '@/types/api';
import type { PayMethod } from '@/api/crypto';

/**
 * Staff-issued payment requests and the gateway configuration, for the admin
 * payments page. The payer-side hooks (status / pay / confirm) live below the
 * public /pay page; these are the staff side.
 */

export const PAYMENT_LINK_STATES = ['ACTIVE', 'PAID', 'EXPIRED', 'CANCELLED'] as const;
export type PaymentLinkState = (typeof PAYMENT_LINK_STATES)[number];

/** The file types the server takes, for the pickers. */
export const DOCUMENT_ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.pptx,.txt,.md,.csv';

export interface PaymentFile {
  id: string;
  fromCustomer: boolean;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface PaymentRequestStatus {
  code: string;
  state: PaymentLinkState;
  /** When the page ends; null when it does not. */
  expiresAt: string | null;
  files: PaymentFile[];
  allowUploads: boolean;
  title: string;
  description: string | null;
  /** BigInt-safe digit string, in Tomans. */
  amount: string;
  currency: string;
  /** Invoice lines, when the bill has them; empty for a one-line bill. */
  items: { description: string; quantity: number; unitAmount: string; lineTotal: string }[];
  vatAmount: string | null;
  paid: boolean;
  paidAt: string | null;
  /** The gateway's number for the payment; null until it is paid. */
  receipt: string | null;
}

export function usePaymentRequestStatus(code: string | undefined) {
  return useQuery({
    queryKey: ['payment-request', code],
    queryFn: async () =>
      (await api.get<PaymentRequestStatus>(`/payments/requests/${encodeURIComponent(code!)}`)).data,
    enabled: Boolean(code),
    retry: false,
  });
}

function filesForm(files: File[], payload?: unknown): FormData {
  const form = new FormData();
  if (payload !== undefined) form.append('payload', JSON.stringify(payload));
  for (const file of files) form.append('files', file);
  return form;
}

/** Files from the person holding the link. */
export function useSendPaymentFiles(code: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { files: File[]; onProgress?: (percent: number) => void }) =>
      (
        await api.upload<PaymentRequestStatus>(
          'POST',
          `/payments/requests/${encodeURIComponent(code!)}/files`,
          filesForm(input.files),
          { onProgress: input.onProgress },
        )
      ).data,
    onSuccess: (status) => queryClient.setQueryData(['payment-request', code], status),
  });
}

export function usePayPaymentRequest() {
  return useMutation({
    /** The language decides which edition of the page the gateway returns to. */
    mutationFn: async ({ code, locale, method }: { code: string; locale: string; method?: PayMethod }) =>
      (
        await api.post<{ redirectUrl: string | null; reference: string }>(
          `/payments/requests/${encodeURIComponent(code)}/pay`,
          { locale, method },
        )
      ).data,
  });
}

export function useConfirmPaymentRequest(code: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (reference: string) =>
      (await api.post<{ status: TransactionItem['status']; code: string }>('/payments/requests/confirm', { reference })).data,
    // The confirm is idempotent server-side; refreshing the status shows the
    // settled result however the callback and this call raced.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payment-request', code] }),
  });
}

/**
 * How this deployment takes money. Metadata only: the merchant id is a
 * credential and never leaves the server — the page shows whether it is set.
 */
export interface PaymentConfig {
  driver: string;
  merchantConfigured: boolean;
  /** True while the public Zibal test merchant is in use. */
  testMerchant: boolean;
  commissionPercent: number;
  callbackUrl: string;
}

export function usePaymentConfig() {
  return useQuery({
    queryKey: ['payment-config'],
    queryFn: async () => (await api.get<PaymentConfig>('/payments/config')).data,
    retry: false,
  });
}

export interface PaymentRequestListItem {
  id: string;
  code: string;
  title: string;
  amount: string;
  currency: string;
  beneficiaryName: string | null;
  /** Masked by the server to the last four digits. */
  beneficiaryIban: string | null;
  paidAt: string | null;
  createdAt: string;
  payerName: string | null;
  state: PaymentLinkState;
  payUrl: string;
  expiresAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  /** When the customer first opened the page. */
  openedAt: string | null;
  /** How many files the customer has sent. */
  customerFiles: number;
}

export function usePaymentRequestList(query: { page: number; pageSize: number; search?: string; state?: string }) {
  return useQuery({
    queryKey: ['payment-requests', 'list', query],
    queryFn: async () =>
      (await api.get<Paged<PaymentRequestListItem>>('/payments/requests', { params: { ...query } })).data,
  });
}

export interface PaymentRequestDetail {
  id: string;
  code: string;
  title: string;
  description: string | null;
  amount: string;
  state: PaymentLinkState;
  payUrl: string;
  paidAt: string | null;
  expiresAt: string | null;
  customerName: string | null;
  customerPhone: string | null;
  allowUploads: boolean;
  createdAt: string;
  createdByName: string | null;
  openedAt: string | null;
  /** Whether the price may still change. */
  priceOpen: boolean;
  /** What staff changed after making it, newest first. */
  history: {
    id: string;
    action: string;
    by: string | null;
    meta: { amountFrom?: string; amountTo?: string; names?: string[] } | null;
    createdAt: string;
  }[];
  files: PaymentFile[];
  intents: {
    id: string;
    status: TransactionItem['status'];
    driver: string;
    reference: string | null;
    failureReason: string | null;
    createdAt: string;
  }[];
}

const deskPath = (id: string) => `/payments/admin/requests/${id}`;

export const paymentFilePath = (id: string, fileId: string) => `${deskPath(id)}/files/${fileId}`;

export function usePaymentRequestDetail(id: string) {
  return useQuery({
    queryKey: ['payment-requests', 'one', id],
    queryFn: async () => (await api.get<PaymentRequestDetail>(deskPath(id))).data,
  });
}

function usePaymentRequestMutation<TInput>(run: (input: TInput) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payment-requests'] }),
  });
}

export function useUpdatePaymentRequest(id: string) {
  return usePaymentRequestMutation(
    (
      input: {
        expiresInHours?: number | null;
        cancelled?: boolean;
      } & Partial<Pick<CreatePaymentRequestInput, 'title' | 'amount' | 'description' | 'customerName' | 'customerPhone' | 'allowUploads'>>,
    ) =>
      api.patch(deskPath(id), input),
  );
}

export function useAddPaymentFiles(id: string) {
  return usePaymentRequestMutation((files: File[]) => api.upload('POST', `${deskPath(id)}/files`, filesForm(files)));
}

export function useRemovePaymentFile(id: string) {
  return usePaymentRequestMutation((fileId: string) => api.delete(paymentFilePath(id, fileId)));
}

/** One row of the transactions ledger: a payment attempt, whatever it paid for. */
export interface TransactionItem {
  id: string;
  purpose: 'ORDER' | 'SUBSCRIPTION' | 'PAYMENT_REQUEST';
  status: 'CREATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUNDED';
  amount: string;
  currency: string;
  reference: string | null;
  driver: string;
  failureReason: string | null;
  settledAt: string | null;
  createdAt: string;
  orderCode: string | null;
  subscriptionCode: string | null;
  requestCode: string | null;
  requestTitle: string | null;
}

export function useTransactions(page: number, status: string | undefined, search: string) {
  const params = new URLSearchParams({ page: String(page), pageSize: '20' });
  if (status) params.set('status', status);
  if (search.trim()) params.set('search', search.trim());
  return useQuery({
    queryKey: ['payment-transactions', page, status, search],
    queryFn: async () =>
      (await api.get<Paged<TransactionItem>>(`/payments/transactions?${params.toString()}`)).data,
  });
}

export interface CreatePaymentRequestInput {
  title: string;
  /** Whole Toman, digits only. */
  amount: string;
  description?: string;
  beneficiaryIban?: string;
  beneficiaryName?: string;
  /** "kind:id" of whoever shares in it; see usePayeeSearch. */
  payee?: string;
  /** Absent: the link never ends. */
  expiresInHours?: number;
  customerName?: string;
  customerPhone?: string;
  allowUploads?: boolean;
}

export function useCreatePaymentRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      link: CreatePaymentRequestInput;
      files: File[];
      onProgress?: (percent: number) => void;
    }) =>
      (
        await api.upload<{ id: string; code: string; payUrl: string; amount: string; expiresAt: string | null }>(
          'POST',
          '/payments/requests',
          filesForm(input.files, input.link),
          { onProgress: input.onProgress },
        )
      ).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payment-requests'] }),
  });
}
