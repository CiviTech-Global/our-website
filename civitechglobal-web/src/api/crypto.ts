import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/config/api';
import type { Paged } from '@/types/api';

/** Paying in crypto, and the wallets people are paid to. Public addresses only. */

/** What has a name and a price. */
export const ASSETS = ['USDT', 'TRX', 'TON', 'BTC', 'BNB', 'SOL', 'DOGE'] as const;
export type Asset = (typeof ASSETS)[number];
/** What a payer chooses. Plain USDT travels on TRON; the others name their network. */
export type Coin = Asset | 'USDT_BSC' | 'USDT_TON' | 'USDT_SOL' | 'USDT_ETH';
/** What a wallet calls it: "USDT" on every network. */
export const assetOf = (coin: Coin) => coin.split('_')[0] as Asset;
export const NETWORKS = ['TRON', 'BSC', 'ETH', 'TON', 'SOL', 'BTC', 'DOGE'] as const;
export type Network = (typeof NETWORKS)[number];
export type Wallets = Partial<Record<Network, string>>;
/** How a payer pays: the card gateway unless they choose otherwise. */
export type PayMethod = 'card' | 'crypto';
export type TransferStatus = 'WAITING' | 'CONFIRMED' | 'REVIEW' | 'REPLACED' | 'REJECTED';

export interface CryptoTransfer {
  id: string;
  recipient: 'PLATFORM' | 'PARTNER';
  recipientName: string | null;
  coin: Coin;
  network: Network;
  address: string;
  /** Exact, as a decimal string: "3.440037". */
  amount: string;
  amountIrt: string;
  status: TransferStatus;
  expiresAt: string;
  claimedTxId: string | null;
  txId: string | null;
}

export interface CryptoCheckout {
  reference: string;
  state: 'OPEN' | 'PAID' | 'CLOSED';
  title: string;
  amount: string;
  recipients: number;
  returnUrl: string | null;
  coins: Array<{ coin: Coin; network: Network; about: string }>;
  transfers: CryptoTransfer[];
}

/** Whether this visitor may pay in crypto. The server decides, by language and place. */
export function useCryptoOffer() {
  return useQuery({
    queryKey: ['crypto-offer', window.location.pathname.split('/')[1]],
    queryFn: async () => (await api.get<{ offered: boolean }>('/crypto/offer')).data,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

const checkoutKey = (reference: string) => ['crypto-checkout', reference];

export function useCryptoCheckout(reference: string) {
  return useQuery({
    queryKey: checkoutKey(reference),
    queryFn: async () => (await api.get<CryptoCheckout>(`/crypto/checkout/${reference}`)).data,
    enabled: reference !== '',
    retry: false,
    refetchInterval: (query) => {
      const data = query.state.data;
      return data?.state === 'OPEN' && data.transfers.length > 0 ? 15_000 : false;
    },
  });
}

export function useCryptoQuote(reference: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (coin: Coin) => (await api.post<CryptoCheckout>(`/crypto/checkout/${reference}/quote`, { coin })).data,
    onSuccess: (data) => queryClient.setQueryData(checkoutKey(reference), data),
  });
}

export function useClaimTransaction(reference: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { transferId: string; txId: string }) =>
      (await api.post<CryptoCheckout>(`/crypto/checkout/${reference}/transaction`, input)).data,
    onSuccess: (data) => queryClient.setQueryData(checkoutKey(reference), data),
  });
}

// --- Where a member is paid -------------------------------------------------

export type PayeeKind = 'user' | 'company' | 'shop' | 'expert';

export interface OwnPayee {
  kind: PayeeKind;
  id: string;
  name: string;
  iban: string | null;
  wallets: Wallets;
}

export function useOwnPayees() {
  return useQuery({
    queryKey: ['own-payees'],
    queryFn: async () => (await api.get<OwnPayee[]>('/crypto/payees/mine')).data,
  });
}

export function useSaveOwnPayee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, id, ...body }: { kind: PayeeKind; id: string; iban: string; wallets: Wallets; password: string }) =>
      (await api.put<OwnPayee[]>(`/crypto/payees/mine/${kind}/${id}`, body)).data,
    onSuccess: (data) => queryClient.setQueryData(['own-payees'], data),
  });
}

// --- The desk ---------------------------------------------------------------

export interface FoundPayee {
  kind: PayeeKind;
  id: string;
  name: string;
  hasIban: boolean;
  networks: Network[];
}

export function usePayeeSearch(term: string) {
  return useQuery({
    queryKey: ['payee-search', term],
    queryFn: async () => (await api.get<FoundPayee[]>('/crypto/admin/payees', { params: { search: term } })).data,
    enabled: term.length >= 2,
  });
}

export interface CryptoSettings {
  enabled: boolean;
  wallets: Wallets;
  commissionPercent: number;
  /** Toman for one coin; a coin without an agreed price is missing. */
  rates: Partial<Record<Coin, string>>;
}

export function useCryptoSettings() {
  return useQuery({
    queryKey: ['crypto-settings'],
    queryFn: async () => (await api.get<CryptoSettings>('/crypto/admin/settings')).data,
  });
}

export function useSaveCryptoSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { enabled: boolean; wallets: Wallets; password: string }) =>
      (await api.put('/crypto/admin/settings', input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crypto-offer'] });
      return queryClient.invalidateQueries({ queryKey: ['crypto-settings'] });
    },
  });
}

export const TRANSFER_VIEWS = ['attention', 'received', 'all'] as const;
export type TransferView = (typeof TRANSFER_VIEWS)[number];

export interface AdminTransfer extends CryptoTransfer {
  received: string | null;
  receivedAt: string | null;
  rateIrt: string;
  code: string | null;
  title: string | null;
  createdAt: string;
  needsDecision: boolean;
}

export function useCryptoTransfers(query: { page: number; show: TransferView }) {
  return useQuery({
    queryKey: ['crypto-transfers', query],
    queryFn: async () => (await api.get<Paged<AdminTransfer>>('/crypto/admin/transfers', { params: { ...query } })).data,
  });
}

export function useReviewTransfer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) =>
      (await api.post(`/crypto/admin/transfers/${id}/review`, { accept })).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crypto-transfers'] }),
  });
}
