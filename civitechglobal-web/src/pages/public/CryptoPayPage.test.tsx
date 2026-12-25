import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import { ToastProvider } from '@/contexts/ToastContext';
import type { CryptoCheckout, CryptoTransfer } from '@/api/crypto';

/**
 * The page people send money from. What must hold: it shows an address only
 * while its price does, and never asks again for a share that has arrived.
 */

const mocks = vi.hoisted(() => ({ data: undefined as CryptoCheckout | undefined, quote: vi.fn(async () => undefined) }));
vi.mock('@/api/crypto', async (original) => ({
  assetOf: (await original<typeof import('@/api/crypto')>()).assetOf,
  useCryptoCheckout: () => ({ data: mocks.data, isLoading: false, isError: false }),
  useCryptoQuote: () => ({ mutateAsync: mocks.quote, isPending: false }),
  useClaimTransaction: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
const { default: CryptoPayPage } = await import('./CryptoPayPage');

const transfer = (extra: Partial<CryptoTransfer> = {}): CryptoTransfer => ({
  id: 't1',
  recipient: 'PLATFORM',
  recipientName: null,
  coin: 'USDT',
  network: 'TRON',
  address: 'ADDRESS-OURS',
  amount: '3.440037',
  amountIrt: '1000000',
  status: 'WAITING',
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  claimedTxId: null,
  txId: null,
  ...extra,
});
const show = (extra: Partial<CryptoCheckout>) => {
  mocks.data = {
    reference: 'cr_1',
    state: 'OPEN',
    title: 'Bill',
    amount: '1000000',
    recipients: 1,
    returnUrl: null,
    coins: [{ coin: 'USDT', network: 'TRON', about: '3.44' }],
    transfers: [],
    ...extra,
  };
  render(
    <MemoryRouter initialEntries={['/pay/crypto?ref=cr_1']}>
      <LocaleProvider>
        <ToastProvider>
          <CryptoPayPage />
        </ToastProvider>
      </LocaleProvider>
    </MemoryRouter>,
  );
};

beforeEach(() => vi.clearAllMocks());

describe('paying in crypto', () => {
  it('asks for a coin first', async () => {
    show({});
    await userEvent.click(screen.getByRole('button', { name: /USDT/ }));
    expect(mocks.quote).toHaveBeenCalledWith('USDT');
  });

  it('names the network beside each Tether, and calls them all USDT', async () => {
    show({
      coins: [
        { coin: 'USDT', network: 'TRON', about: '3.44' },
        { coin: 'USDT_BSC', network: 'BSC', about: '3.44' },
      ],
    });
    expect(screen.queryByText(/USDT_BSC/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /USDT.*BEP-20/ }));
    expect(mocks.quote).toHaveBeenCalledWith('USDT_BSC');
  });

  it('gives the exact amount and the address', () => {
    show({ transfers: [transfer()] });
    expect(screen.getByText('3.440037')).toBeInTheDocument();
    expect(screen.getByText('ADDRESS-OURS')).toBeInTheDocument();
  });

  it('takes the address away once the price has ended', () => {
    show({ transfers: [transfer({ expiresAt: new Date(Date.now() - 1000).toISOString() })] });
    expect(screen.queryByText('ADDRESS-OURS')).not.toBeInTheDocument();
  });

  it('asks only for the share that is missing', () => {
    show({
      recipients: 2,
      transfers: [
        transfer({ id: 't2', recipient: 'PARTNER', recipientName: 'Sara', address: 'ADDRESS-THEIRS', status: 'CONFIRMED' }),
        transfer(),
      ],
    });
    expect(screen.queryByText('ADDRESS-THEIRS')).not.toBeInTheDocument();
    expect(screen.getByText('ADDRESS-OURS')).toBeInTheDocument();
  });

  it('shows no address on a payment that is closed or paid', () => {
    show({ state: 'CLOSED', transfers: [transfer()] });
    expect(screen.queryByText('ADDRESS-OURS')).not.toBeInTheDocument();
  });
});
