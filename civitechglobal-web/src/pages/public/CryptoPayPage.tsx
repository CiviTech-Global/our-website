import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { QRCodeSVG } from 'qrcode.react';
import { Bitcoin, CheckCircle2, Clock3, Copy, TriangleAlert } from 'lucide-react';
import {
  assetOf,
  useClaimTransaction,
  useCryptoCheckout,
  useCryptoQuote,
  type Coin,
  type CryptoCheckout,
  type CryptoTransfer,
} from '@/api/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDateTime } from '@/i18n/utils';
import { apiMessage } from '@/lib/apiMessage';
import { useDocumentTitle } from '@/lib/documentTitle';
import { count, fill, toman } from '@/lib/planFormat';
import { useToast } from '@/contexts/ToastContext';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';

/**
 * Where a payer sends crypto (/pay/crypto?ref=…): the "gateway" is our own page.
 *
 * It names a coin, an address and an exact amount for each recipient, then
 * asks the server until everything has arrived. Nothing here can mark a
 * payment paid; the server reads that from the chain.
 */
export default function CryptoPayPage() {
  const { t, locale } = useLocale();
  const c = t.crypto;
  useDocumentTitle(c.title);
  const [params] = useSearchParams();
  const reference = params.get('ref') ?? '';
  const checkout = useCryptoCheckout(reference);
  const quote = useCryptoQuote(reference);
  const { showToast } = useToast();
  const [choosing, setChoosing] = useState(false);
  const data = checkout.data;

  async function choose(coin: Coin) {
    try {
      await quote.mutateAsync(coin);
      setChoosing(false);
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  const open = data?.state === 'OPEN';
  const undecided = data?.transfers.every((row) => row.status !== 'WAITING') ?? true;
  const picking = open && data.coins.length > 0 && (choosing || data.transfers.length === 0);

  return (
    <div className="page-frame page-frame-reading">
      <AnimatedSection className="mb-8 text-center">
        <Bitcoin className="mx-auto mb-3 size-10 text-accent-text" aria-hidden="true" />
        <h1 className="detail-title">{c.title}</h1>
        <p className="mx-auto mt-3 max-w-md text-text-secondary">{c.subtitle}</p>
      </AnimatedSection>

      {checkout.isLoading && (
        <div className="flex justify-center">
          <Spinner size={28} label={t.common.loading} />
        </div>
      )}
      {(reference === '' || checkout.isError) && <EmptyState title={t.pay.notFoundTitle} description={t.pay.notFoundBody} />}
      {data?.state === 'CLOSED' && <EmptyState title={c.closedTitle} description={c.closedBody} />}
      {data?.state === 'PAID' && <Paid data={data} />}

      {open && (
        <div className="flex flex-col gap-4">
          <Card glass>
            <p className="text-sm text-text-primary">{data.title}</p>
            <p className="mt-1 text-lg font-semibold text-text-primary">
              {toman(data.amount, locale)} {t.pay.irt}
            </p>
            {data.recipients > 1 && (
              <p className="mt-3 text-sm text-text-secondary">
                {fill(c.shared, { count: count(data.recipients, locale) })}
              </p>
            )}
          </Card>

          {data.transfers.length === 0 && data.coins.length === 0 && <EmptyState title={c.noCoins} />}

          {picking && (
            <Card>
              <h2 className="text-base font-semibold text-text-primary">{c.chooseCoin}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.coins.map((option) => (
                  <li key={option.coin}>
                    <button
                      type="button"
                      disabled={quote.isPending}
                      onClick={() => void choose(option.coin)}
                      className="w-full rounded-lg border border-border-default px-4 py-3 text-start transition-colors hover:border-brand-green-600 disabled:opacity-50 dark:hover:border-brand-green-400"
                    >
                      <span className="block font-medium text-text-primary">{c.coins[assetOf(option.coin)]}</span>
                      <span className="block text-xs text-text-muted">
                        {c.networks[option.network]} · {fill(c.about, { amount: `\u2066${option.about} ${assetOf(option.coin)}\u2069` })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {!picking &&
            data.transfers.map((transfer) => (
              <Transfer
                key={transfer.id}
                transfer={transfer}
                reference={reference}
                named={data.recipients > 1 || transfer.recipient === 'PARTNER'}
                renewing={quote.isPending}
                onRenew={() => void choose(transfer.coin)}
              />
            ))}

          {!picking && !undecided && (
            <>
              <p className="flex items-start gap-2 text-sm text-text-secondary">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-amber-500 dark:text-brand-amber-400" aria-hidden="true" />
                {c.final}
              </p>
              <p className="flex items-start gap-2 text-sm text-text-secondary" role="status">
                <Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {c.waiting}
              </p>
            </>
          )}
          {!picking && data.transfers.length > 0 && data.coins.length > 0 && (
            <Button type="button" variant="ghost" className="w-fit" onClick={() => setChoosing(true)}>
              {c.otherCoin}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Paid({ data }: { data: CryptoCheckout }) {
  const { t } = useLocale();
  const c = t.crypto;
  return (
    <Card glass className="text-center">
      <CheckCircle2 className="mx-auto size-10 text-brand-green-600 dark:text-brand-green-400" aria-hidden="true" />
      <h2 className="mt-3 text-lg font-semibold text-text-primary">{c.paidTitle}</h2>
      <p className="mt-2 text-sm text-text-secondary">{c.paidBody}</p>
      {data.returnUrl && (
        <Button type="button" className="mt-5" onClick={() => window.location.assign(data.returnUrl!)}>
          {c.done}
        </Button>
      )}
    </Card>
  );
}

/** True once the moment has passed, without the parent having to ask. */
function usePassed(iso: string): boolean {
  // Which moment has passed, so a renewed price starts out as not passed.
  const [passed, setPassed] = useState(() => (Date.parse(iso) <= Date.now() ? iso : null));
  useEffect(() => {
    const timer = setTimeout(() => setPassed(iso), Math.max(0, Date.parse(iso) - Date.now()));
    return () => clearTimeout(timer);
  }, [iso]);
  return passed === iso;
}

function Transfer({
  transfer,
  reference,
  named,
  renewing,
  onRenew,
}: {
  transfer: CryptoTransfer;
  reference: string;
  named: boolean;
  renewing: boolean;
  onRenew: () => void;
}) {
  const { t, locale } = useLocale();
  const c = t.crypto;
  const ended = usePassed(transfer.expiresAt);
  const waiting = transfer.status === 'WAITING';
  // After a claim the payer has sent it: the address must not vanish under them.
  const hidden = ended && !transfer.claimedTxId;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-text-primary">
          {named
            ? transfer.recipient === 'PLATFORM'
              ? c.toUs
              : fill(c.toPartner, { name: transfer.recipientName ?? '' })
            : c.coins[assetOf(transfer.coin)]}
        </h2>
        {transfer.status === 'CONFIRMED' && <Badge variant="success">{c.received}</Badge>}
      </div>

      {transfer.status === 'REVIEW' && <p className="mt-3 text-sm text-text-secondary">{c.review}</p>}

      {waiting && hidden && (
        <div className="mt-4 flex flex-col gap-3">
          <p className="text-sm text-text-secondary">{c.ended}</p>
          <Button type="button" className="w-fit" isLoading={renewing} onClick={onRenew}>
            {c.renew}
          </Button>
        </div>
      )}

      {waiting && !hidden && (
        <div className="mt-4 flex flex-col gap-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <div className="w-fit shrink-0 rounded bg-white p-3">
              <QRCodeSVG value={transfer.address} size={132} />
            </div>
            <dl className="flex min-w-0 flex-col gap-4">
              <CopyRow label={c.amount} value={transfer.amount} suffix={assetOf(transfer.coin)} button={c.copyAmount} strong />
              <CopyRow label={c.address} value={transfer.address} button={c.copyAddress} />
            </dl>
          </div>
          <p className="text-sm font-medium text-text-primary">
            {fill(c.network, { network: `\u2068${c.networks[transfer.network]}\u2069` })}
          </p>
          <p className="text-sm text-text-secondary">{c.amountHint}</p>
          <p className="text-xs text-text-muted">{fill(c.until, { time: formatDateTime(transfer.expiresAt, locale) })}</p>
        </div>
      )}

      {waiting && <Claim transfer={transfer} reference={reference} />}
    </Card>
  );
}

function CopyRow({
  label,
  value,
  suffix,
  button,
  strong,
}: {
  label: string;
  value: string;
  suffix?: string;
  button: string;
  strong?: boolean;
}) {
  const { t } = useLocale();
  const { showToast } = useToast();
  return (
    <div>
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-1 flex flex-col items-start gap-2">
        <span dir="ltr" className={`select-all break-all font-mono text-text-primary ${strong ? 'text-lg font-semibold' : 'text-sm'}`}>
          {value}
          {suffix && <span className="select-none"> {suffix}</span>}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              showToast(t.crypto.copied, 'success');
            } catch {
              showToast(value, 'info');
            }
          }}
        >
          <Copy className="size-4" aria-hidden="true" />
          {button}
        </Button>
      </dd>
    </div>
  );
}

/** "This one was mine": needed for BNB, a way out for the rest. */
function Claim({ transfer, reference }: { transfer: CryptoTransfer; reference: string }) {
  const { t } = useLocale();
  const c = t.crypto;
  const claim = useClaimTransaction(reference);
  const { showToast } = useToast();
  const [txId, setTxId] = useState('');
  const id = `tx-${transfer.id}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await claim.mutateAsync({ transferId: transfer.id, txId: txId.trim() });
      setTxId('');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <form onSubmit={submit} className="mt-5 flex flex-col gap-3 border-t border-border-default pt-4">
      {transfer.claimedTxId && (
        <p className="text-sm text-text-secondary" role="status">
          {c.txLooking} <span dir="ltr" className="break-all font-mono text-xs">{transfer.claimedTxId}</span>
        </p>
      )}
      <FormField label={c.txLabel} htmlFor={id} hint={transfer.coin === 'BNB' ? c.txNeeded : c.txHint}>
        <Input
          id={id}
          required
          minLength={20}
          maxLength={120}
          autoComplete="off"
          spellCheck={false}
          className="ltr font-mono"
          value={txId}
          onChange={(e) => setTxId(e.target.value)}
        />
      </FormField>
      <Button type="submit" size="sm" variant="outline" className="w-fit" isLoading={claim.isPending}>
        {c.txSend}
      </Button>
    </form>
  );
}
