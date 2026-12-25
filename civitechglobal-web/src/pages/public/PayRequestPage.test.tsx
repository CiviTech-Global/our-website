import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '@/contexts/ToastContext';
import type { PaymentRequestStatus } from '@/api/payments';
import en from '@/i18n/en';

/** The page a customer pays from. It must say what happened to their money. */

const mocks = vi.hoisted(() => ({ page: undefined as unknown, attempt: undefined as string | undefined }));
vi.mock('@/i18n/LocaleProvider', async (original) => ({
  ...(await original<typeof import('@/i18n/LocaleProvider')>()),
  useLocale: () => ({ locale: 'en', setLocale: vi.fn(), t: en }),
}));
vi.mock('@/components/crypto', () => ({ CryptoPayButton: () => null }));
vi.mock('@/api/payments', async (original) => ({
  ...(await original<typeof import('@/api/payments')>()),
  usePaymentRequestStatus: () => ({ data: mocks.page, isLoading: false, isError: false, isFetching: false, refetch: vi.fn() }),
  usePayPaymentRequest: () => ({ mutateAsync: vi.fn(), isPending: false, isError: false }),
  useSendPaymentFiles: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useConfirmPaymentRequest: () => ({
    mutateAsync: vi.fn(async () => undefined),
    reset: vi.fn(),
    isError: false,
    data: mocks.attempt && { status: mocks.attempt, code: 'ABCD' },
  }),
}));
const { default: PayRequestPage } = await import('./PayRequestPage');

function show(extra: Partial<PaymentRequestStatus> = {}) {
  mocks.page = {
    code: 'ABCD',
    state: 'ACTIVE',
    expiresAt: null,
    files: [],
    allowUploads: false,
    title: 'Logo design',
    description: null,
    amount: '1000000',
    currency: 'IRT',
    items: [],
    vatAmount: null,
    paid: false,
    paidAt: null,
    receipt: null,
    ...extra,
  };
  render(
    <MemoryRouter initialEntries={['/pay?code=ABCD']}>
      <ToastProvider>
        <PayRequestPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.attempt = undefined;
});

describe('PayRequestPage', () => {
  it('offers the payment', () => {
    show();
    expect(screen.getByRole('button', { name: en.pay.payButton })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when the payment did not go through, and still offers it', () => {
    mocks.attempt = 'FAILED';
    show();
    expect(screen.getByRole('alert')).toHaveTextContent(en.pay.failedTitle);
    expect(screen.getByRole('button', { name: en.pay.payButton })).toBeInTheDocument();
  });

  it('says when the answer is not final yet', () => {
    mocks.attempt = 'PENDING';
    show();
    expect(screen.getByText(en.pay.pendingBody)).toBeInTheDocument();
  });

  it('shows the lines and the tax the amount is made of', () => {
    show({ vatAmount: '100000', items: [{ description: 'Hosting', quantity: 3, unitAmount: '300000', lineTotal: '900000' }] });
    expect(screen.getByText('Hosting × 3')).toBeInTheDocument();
    expect(screen.getByText(en.pay.vat)).toBeInTheDocument();
  });

  it('gives a receipt once paid, and asks for nothing more', () => {
    mocks.attempt = 'SUCCEEDED';
    show({ state: 'PAID', paid: true, paidAt: '2026-12-25T10:00:00Z', receipt: '3714061970' });
    expect(screen.getByText('3714061970')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.pay.print })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.pay.payButton })).not.toBeInTheDocument();
  });
});
