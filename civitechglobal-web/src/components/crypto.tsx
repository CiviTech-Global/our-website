import { Bitcoin, ShieldAlert } from 'lucide-react';
import { NETWORKS, useCryptoOffer, type Wallets } from '@/api/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { Button, type ButtonProps } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';

/** "Pay with crypto", beside the usual pay button, for whoever is offered it. */
export function CryptoPayButton(props: Pick<ButtonProps, 'onClick' | 'isLoading' | 'disabled' | 'size' | 'className'>) {
  const { t } = useLocale();
  const offer = useCryptoOffer();
  if (!offer.data?.offered) return null;
  return (
    <Button type="button" variant="outline" {...props}>
      <Bitcoin className="size-4" aria-hidden="true" />
      {t.crypto.payButton}
    </Button>
  );
}

/** One public address per network. */
export function WalletFields({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: Wallets;
  onChange: (next: Wallets) => void;
  disabled?: boolean;
}) {
  const { t } = useLocale();
  const c = t.crypto;
  return (
    <>
      <p className="flex items-start gap-2 text-label text-app-text-3">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-status-warning" aria-hidden="true" />
        {c.publicOnly}
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {NETWORKS.map((network) => (
          <FormField
            key={network}
            label={c.networks[network]}
            htmlFor={`${id}-${network}`}
            hint={network === 'SOL' ? c.solanaHint : undefined}
          >
            <Input
              id={`${id}-${network}`}
              className="ltr font-mono"
              maxLength={100}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              value={value[network] ?? ''}
              onChange={(e) => onChange({ ...value, [network]: e.target.value.trim() })}
            />
          </FormField>
        ))}
      </div>
    </>
  );
}
