import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/contexts/ToastContext';
import type { PaymentRequestDetail } from '@/api/payments';
import en from '@/i18n/en';

const l = en.payLinks;
const mocks = vi.hoisted(() => ({ detail: undefined as unknown, update: vi.fn(async () => undefined), create: vi.fn() }));
const mutation = (mutateAsync: unknown = vi.fn()) => ({ mutateAsync, isPending: false });

vi.mock('@/i18n/LocaleProvider', async (original) => ({
  ...(await original<typeof import('@/i18n/LocaleProvider')>()),
  useLocale: () => ({ locale: 'en', setLocale: vi.fn(), t: en }),
}));
vi.mock('@/api/crypto', () => ({ usePayeeSearch: () => ({ data: undefined }) }));
vi.mock('@/api/payments', async (original) => ({
  ...(await original<typeof import('@/api/payments')>()),
  usePaymentConfig: () => ({ data: undefined }),
  usePaymentRequestList: () => ({ data: { items: [], total: 0, totalPages: 1 }, isLoading: false, isError: false }),
  usePaymentRequestDetail: () => ({ data: mocks.detail, isError: false }),
  useUpdatePaymentRequest: () => mutation(mocks.update),
  useCreatePaymentRequest: () => mutation(mocks.create),
  useAddPaymentFiles: () => mutation(),
  useRemovePaymentFile: () => mutation(),
}));
const { default: PaymentLinksPage } = await import('./PaymentLinksPage');

const detail = (extra: Partial<PaymentRequestDetail> = {}): PaymentRequestDetail => ({
  id: 'r1',
  code: 'ABCD',
  title: 'Logo design',
  description: 'Three drafts',
  amount: '1000000',
  state: 'ACTIVE',
  payUrl: 'https://example.com/pay?code=ABCD',
  paidAt: null,
  expiresAt: null,
  openedAt: null,
  customerName: 'Sara',
  customerPhone: null,
  allowUploads: true,
  createdAt: '2026-12-25T10:00:00Z',
  createdByName: 'Staff',
  priceOpen: true,
  history: [],
  files: [],
  intents: [],
  ...extra,
});
const show = (address = '/admin/payment-links') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <ToastProvider>
        <PaymentLinksPage />
      </ToastProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  mocks.detail = undefined;
  mocks.update.mockClear();
  mocks.create.mockReset().mockResolvedValue({ id: 'r2', code: 'EFGH', payUrl: 'https://example.com/pay?code=EFGH', amount: '1000000', expiresAt: null });
});

describe('PaymentLinksPage', () => {
  it('makes a link from a title and a price, whatever digits are typed', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: l.newLink }));
    await user.type(screen.getByLabelText(l.service), 'Logo design');
    await user.type(screen.getByLabelText(l.price), '۱۰۰۰۰۰۰');
    expect(screen.getByLabelText(l.price)).toHaveValue('1,000,000');
    expect(screen.getByText(/10,000,000 rials/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: l.create }));

    expect(mocks.create.mock.calls[0][0].link).toMatchObject({ title: 'Logo design', amount: '1000000', expiresInHours: 48 });
    expect(await screen.findByText('https://example.com/pay?code=EFGH')).toBeInTheDocument();
  });

  it('opens the link a notification is about, and corrects it', async () => {
    const user = userEvent.setup();
    mocks.detail = detail();
    show('/admin/payment-links?open=r1');
    expect(screen.getByText(l.notOpened)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: l.edit }));
    await user.clear(screen.getByLabelText(l.price));
    await user.type(screen.getByLabelText(l.price), '2000000');
    await user.click(screen.getByRole('button', { name: en.common.save }));
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ title: 'Logo design', amount: '2000000' }));
  });

  it('leaves the price alone once a payment has begun', async () => {
    const user = userEvent.setup();
    mocks.detail = detail({ priceOpen: false });
    show('/admin/payment-links?open=r1');
    await user.click(screen.getByRole('button', { name: l.edit }));
    expect(screen.getByLabelText(l.price)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: en.common.save }));
    expect(mocks.update).toHaveBeenCalledWith(expect.not.objectContaining({ amount: expect.anything() }));
  });

  it('starts a similar link with the same details', async () => {
    const user = userEvent.setup();
    mocks.detail = detail({ state: 'PAID', paidAt: '2026-12-25T11:00:00Z' });
    show('/admin/payment-links?open=r1');
    expect(screen.queryByRole('button', { name: l.edit })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: l.similar }));
    const dialog = screen.getByRole('dialog', { name: l.newLink });
    expect(within(dialog).getByLabelText(l.service)).toHaveValue('Logo design');
    expect(within(dialog).getByLabelText(l.price)).toHaveValue('1,000,000');
  });

  it('shows who changed what', () => {
    mocks.detail = detail({
      history: [{ id: 'h', action: 'payment_link.edited', by: 'Sara Staff', meta: { amountFrom: '500000', amountTo: '1000000' }, createdAt: '2026-12-25T10:00:00Z' }],
    });
    show('/admin/payment-links?open=r1');
    expect(screen.getByRole('dialog')).toHaveTextContent('Edited · 500,000 → 1,000,000 · Sara Staff');
  });
});
