import { ShoppingBag } from 'lucide-react';
import { useSetShopOrdering } from '@/api/trademaster';
import { useToast } from '@/contexts/ToastContext';
import { useLocale } from '@/i18n/LocaleProvider';
import { apiMessage } from '@/lib/apiMessage';
import { features } from '@/lib/features';
import { SegmentedControl } from '@/components/app/SegmentedControl';
import { Badge } from '@/components/ui/Badge';

/**
 * Showcase only, or open for online orders: each shop's own choice.
 *
 * All of it disappears while the site-wide switch is off, because then no shop
 * can take an order whatever its setting says.
 */

/** The choice itself, with what it means underneath. Holds no state. */
export function ShopOrderingChoice({ value, onChange }: { value: boolean; onChange: (acceptsOrders: boolean) => void }) {
  const { t } = useLocale();
  const text = t.trademaster.ordering;
  if (!features.tradeMasterOrders) return null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      <SegmentedControl<'showcase' | 'online'>
        label={text.label}
        value={value ? 'online' : 'showcase'}
        segments={[
          { value: 'showcase', label: text.showcase },
          { value: 'online', label: text.online },
        ]}
        onChange={(next) => {
          if ((next === 'online') !== value) onChange(next === 'online');
        }}
      />
      <p className="text-caption text-app-text-3">{value ? text.onlineHint : text.showcaseHint}</p>
    </div>
  );
}

/** The choice for a shop that exists, saved as soon as it is made. */
export function ShopOrderingControl({
  shop,
  asStaff = false,
}: {
  shop: { id: string; acceptsOrders: boolean };
  asStaff?: boolean;
}) {
  const { t } = useLocale();
  const { showToast } = useToast();
  const save = useSetShopOrdering(asStaff);

  async function change(acceptsOrders: boolean) {
    if (save.isPending) return;
    try {
      await save.mutateAsync({ id: shop.id, acceptsOrders });
      showToast(acceptsOrders ? t.trademaster.ordering.savedOnline : t.trademaster.ordering.savedShowcase, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  // The new choice shows while it saves, and falls back if it is refused.
  const value = save.isPending ? save.variables.acceptsOrders : shop.acceptsOrders;
  return <ShopOrderingChoice value={value} onChange={(next) => void change(next)} />;
}

/** On a public shop: only the shops that take orders are marked. */
export function OrdersOnlineBadge({ acceptsOrders }: { acceptsOrders: boolean }) {
  const { t } = useLocale();
  if (!features.tradeMasterOrders || !acceptsOrders) return null;
  return (
    <Badge variant="success">
      <ShoppingBag className="size-3" aria-hidden="true" />
      {t.trademaster.ordering.badge}
    </Badge>
  );
}
