import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import {
  ASSETS,
  TRANSFER_VIEWS,
  assetOf,
  useCryptoSettings,
  useCryptoTransfers,
  useReviewTransfer,
  useSaveCryptoSettings,
  type AdminTransfer,
  type CryptoSettings,
  type TransferStatus,
  type TransferView,
} from '@/api/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDateTime } from '@/i18n/utils';
import { useAuth } from '@/contexts/AuthProvider';
import { useToast } from '@/contexts/ToastContext';
import { apiMessage } from '@/lib/apiMessage';
import { useDocumentTitle } from '@/lib/documentTitle';
import { count, fill, toman } from '@/lib/planFormat';
import { PageHeader } from '@/components/app/PageHeader';
import { WalletFields } from '@/components/crypto';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';

const STATUS_VARIANT: Record<TransferStatus, BadgeVariant> = {
  WAITING: 'info',
  CONFIRMED: 'success',
  REVIEW: 'warning',
  REPLACED: 'default',
  REJECTED: 'default',
};

/** Staff: our own wallets, and what has arrived or needs a decision. */
export default function CryptoPage() {
  const { t } = useLocale();
  const c = t.crypto;
  useDocumentTitle(c.adminTitle);
  const settings = useCryptoSettings();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={c.adminTitle}
        description={c.adminSubtitle}
        className="mb-0"
        actions={
          <Link to="/dashboard/payouts" className="app-key inline-flex h-9 items-center px-3.5 text-body font-medium">
            {c.payoutsTitle}
          </Link>
        }
      />
      {settings.isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {settings.isError && <EmptyState title={t.errors.networkError} />}
      <Transfers />
      {settings.data && <Settings settings={settings.data} />}
    </div>
  );
}

function Settings({ settings }: { settings: CryptoSettings }) {
  const { t, locale } = useLocale();
  const c = t.crypto;
  const { user } = useAuth();
  const { showToast } = useToast();
  const save = useSaveCryptoSettings();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [wallets, setWallets] = useState(settings.wallets);
  const [password, setPassword] = useState('');
  const isOwner = user?.role === 'SUPER_ADMIN';

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      await save.mutateAsync({ enabled, wallets, password });
      setPassword('');
      showToast(c.saved, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{c.ourWallets}</CardTitle>
        <CardDescription>{c.walletsHint}</CardDescription>
      </CardHeader>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <label className="flex items-start gap-2 text-body text-app-text">
          <input
            type="checkbox"
            className="mt-0.5 size-4 rounded border-app-border"
            checked={enabled}
            disabled={!isOwner}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>
            {c.enable}
            <span className="block text-label text-app-text-4">{c.enableHint}</span>
          </span>
        </label>
        <WalletFields id="our" value={wallets} onChange={setWallets} disabled={!isOwner} />
        <p className="text-body text-app-text-3">
          {fill(c.commission, { percent: count(settings.commissionPercent, locale) })}
        </p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-label text-app-text-4">
          {ASSETS.map((coin) => (
            <li key={coin}>
              <span dir="ltr">{coin}</span>: {settings.rates[coin] ? `${toman(settings.rates[coin], locale)} ${t.payments.irt}` : '—'}
            </li>
          ))}
        </ul>
        {isOwner ? (
          <div className="flex flex-wrap items-end gap-3">
            <FormField label={c.password} htmlFor="our-password" className="w-full sm:w-72">
              <Input
                id="our-password"
                type="password"
                required
                autoComplete="current-password"
                className="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormField>
            <Button type="submit" isLoading={save.isPending}>
              {c.save}
            </Button>
          </div>
        ) : (
          <p className="text-body text-app-text-3">{c.superOnly}</p>
        )}
      </form>
    </Card>
  );
}

function Transfers() {
  const { t } = useLocale();
  const c = t.crypto;
  const [show, setShow] = useState<TransferView>('attention');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError } = useCryptoTransfers({ page, show });

  return (
    <section className="flex flex-col gap-3" aria-label={c.transfers}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-app-text">{c.transfers}</h2>
        <Select
          className="w-52"
          value={show}
          aria-label={c.transfers}
          onChange={(e) => {
            setShow(e.target.value as TransferView);
            setPage(1);
          }}
        >
          {TRANSFER_VIEWS.map((view) => (
            <option key={view} value={view}>
              {c.show[view]}
            </option>
          ))}
        </Select>
      </div>
      {isLoading && <Spinner label={t.common.loading} />}
      {isError && <EmptyState title={t.errors.networkError} />}
      {data?.items.length === 0 && <EmptyState title={c.noTransfers} />}
      <ul className="flex flex-col gap-3">
        {data?.items.map((row) => (
          <li key={row.id}>
            <TransferRow row={row} />
          </li>
        ))}
      </ul>
      {(data?.totalPages ?? 1) > 1 && <Pagination page={page} totalPages={data?.totalPages ?? 1} onPageChange={setPage} />}
    </section>
  );
}

function TransferRow({ row }: { row: AdminTransfer }) {
  const { t, locale } = useLocale();
  const c = t.crypto;
  const { showToast } = useToast();
  const review = useReviewTransfer();
  const txId = row.txId ?? row.claimedTxId;

  async function decide(accept: boolean) {
    try {
      await review.mutateAsync({ id: row.id, accept });
      showToast(c.saved, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-app-text">
            {row.title ?? row.code} {row.title && row.code && <span className="ltr font-mono text-label text-app-text-4">{row.code}</span>}
          </p>
          <p className="mt-0.5 text-label text-app-text-4">
            {row.recipient === 'PLATFORM' ? c.toUs : fill(c.toPartner, { name: row.recipientName ?? '' })} ·{' '}
            {formatDateTime(row.receivedAt ?? row.createdAt, locale)}
          </p>
        </div>
        <Badge variant={STATUS_VARIANT[row.status]}>{c.statuses[row.status]}</Badge>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-2 text-body text-app-text-3 sm:grid-cols-2">
        <div>
          <dt className="text-label text-app-text-4">{c.expected}</dt>
          <dd>
            <span dir="ltr">
              {row.amount} {assetOf(row.coin)}
            </span>{' '}
            ({toman(row.amountIrt, locale)} {t.payments.irt})
          </dd>
        </div>
        <div>
          <dt className="text-label text-app-text-4">{c.arrived}</dt>
          <dd dir="ltr" className="text-start">
            {row.received ? `${row.received} ${assetOf(row.coin)}` : '—'}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-label text-app-text-4">{c.networks[row.network]}</dt>
          <dd dir="ltr" className="break-all text-start font-mono text-label">
            {row.address}
          </dd>
        </div>
        {txId && (
          <div className="min-w-0">
            <dt className="text-label text-app-text-4">{c.txLabel}</dt>
            <dd dir="ltr" className="select-all break-all text-start font-mono text-label">
              {txId}
            </dd>
          </div>
        )}
      </dl>
      {row.needsDecision && (
        <div className="mt-4 flex flex-col gap-3">
          {/* A transaction id nobody could find is also for a person to decide. */}
          {!row.txId && <p className="text-body text-app-text">{c.notFound}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" isLoading={review.isPending} onClick={() => void decide(true)}>
              {c.accept}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={review.isPending} onClick={() => void decide(false)}>
              {c.reject}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
