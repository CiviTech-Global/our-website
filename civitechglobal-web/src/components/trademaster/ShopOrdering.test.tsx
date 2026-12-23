import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import en from '@/i18n/en';

const mocked = vi.hoisted(() => ({
  features: { tradeMasterOrders: true },
  save: { isPending: false, variables: undefined, mutateAsync: vi.fn(async () => undefined) },
  asStaff: vi.fn(),
}));

vi.mock('@/lib/features', () => ({ features: mocked.features }));
vi.mock('@/api/trademaster', () => ({
  useSetShopOrdering: (asStaff: boolean) => {
    mocked.asStaff(asStaff);
    return mocked.save;
  },
}));
vi.mock('@/contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('@/i18n/LocaleProvider', () => ({ useLocale: () => ({ t: en, locale: 'en' }) }));

const { OrdersOnlineBadge, ShopOrderingControl } = await import('./ShopOrdering');
const text = en.trademaster.ordering;

describe('a shop’s ordering switch', () => {
  beforeEach(() => {
    mocked.features.tradeMasterOrders = true;
    vi.clearAllMocks();
  });

  it('shows the shop as it is, and saves the other choice when pressed', () => {
    render(<ShopOrderingControl shop={{ id: 's1', acceptsOrders: false }} asStaff />);
    expect(screen.getByRole('button', { name: text.showcase })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(text.showcaseHint)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: text.showcase }));
    expect(mocked.save.mutateAsync).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: text.online }));
    expect(mocked.save.mutateAsync).toHaveBeenCalledWith({ id: 's1', acceptsOrders: true });
    expect(mocked.asStaff).toHaveBeenCalledWith(true);
  });

  it('marks only the shops that take orders', () => {
    const { rerender } = render(<OrdersOnlineBadge acceptsOrders={false} />);
    expect(screen.queryByText(text.badge)).not.toBeInTheDocument();
    rerender(<OrdersOnlineBadge acceptsOrders />);
    expect(screen.getByText(text.badge)).toBeInTheDocument();
  });

  it('is absent while ordering is off for the whole site', () => {
    mocked.features.tradeMasterOrders = false;
    const { container } = render(
      <>
        <ShopOrderingControl shop={{ id: 's1', acceptsOrders: true }} />
        <OrdersOnlineBadge acceptsOrders />
      </>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
