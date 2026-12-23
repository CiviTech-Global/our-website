import { useState } from 'react';
import { Link } from 'react-router';
import { Link2 } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate } from '@/i18n/utils';
import { useDocumentTitle } from '@/lib/documentTitle';
import { toman } from '@/lib/planFormat';
import {
  usePaymentConfig,
  useTransactions,
  type TransactionItem,
} from '@/api/payments';
import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';

/**
 * Staff: how this deployment takes payments, and every attempt at one. The
 * links staff send to customers have a page of their own.
 */

function GatewayStatusCard() {
  const { t } = useLocale();
  const p = t.payments;
  const config = usePaymentConfig();

  if (config.isLoading) {
    return (
      <Card>
        <div className="flex justify-center py-6">
          <Spinner size={24} label={t.common.loading} />
        </div>
      </Card>
    );
  }
  if (config.isError || !config.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{p.statusCard}</CardTitle>
          <CardDescription>{p.loadError}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const c = config.data;
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>{p.statusCard}</CardTitle>
            <CardDescription>
              {c.driver} · {p.merchantLabel}: {c.merchantConfigured ? p.merchantSet : p.merchantMissing}
            </CardDescription>
          </div>
          <Badge variant={c.testMerchant ? 'warning' : 'success'}>
            {c.testMerchant ? p.modeBadgeTest : p.modeBadgeLive}
          </Badge>
        </div>
      </CardHeader>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-text-muted">{p.commissionLabel}</dt>
          <dd className="mt-1 text-sm text-text-primary">{c.commissionPercent}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-xs text-text-muted">{p.callbackLabel}</dt>
          <dd className="ltr mt-1 break-all text-sm text-text-primary">{c.callbackUrl}</dd>
        </div>
      </dl>
    </Card>
  );
}

const PURPOSE_VARIANT: Record<TransactionItem['purpose'], 'info' | 'success' | 'default'> = {
  ORDER: 'info',
  SUBSCRIPTION: 'success',
  PAYMENT_REQUEST: 'default',
};

const STATUS_VARIANT: Record<TransactionItem['status'], 'success' | 'danger' | 'warning' | 'info' | 'default'> = {
  SUCCEEDED: 'success',
  FAILED: 'danger',
  PENDING: 'warning',
  CREATED: 'info',
  REFUNDED: 'default',
};

function transactionSubject(item: TransactionItem): string {
  if (item.requestTitle) return item.requestTitle;
  return item.orderCode ?? item.subscriptionCode ?? item.requestCode ?? '—';
}

function TransactionsCard() {
  const { t, locale } = useLocale();
  const p = t.payments;
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const list = useTransactions(page, status || undefined, search);

  const purposeLabel: Record<TransactionItem['purpose'], string> = {
    ORDER: p.purposeOrder,
    SUBSCRIPTION: p.purposeSubscription,
    PAYMENT_REQUEST: p.purposePaymentRequest,
  };
  const statusLabel: Record<TransactionItem['status'], string> = {
    SUCCEEDED: p.stSucceeded,
    FAILED: p.stFailed,
    PENDING: p.stPending,
    CREATED: p.stCreated,
    REFUNDED: p.stRefunded,
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{p.transactionsCard}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={p.filterStatusLabel}>
              <option value="">{p.filterAll}</option>
              <option value="SUCCEEDED">{p.stSucceeded}</option>
              <option value="PENDING">{p.stPending}</option>
              <option value="FAILED">{p.stFailed}</option>
              <option value="REFUNDED">{p.stRefunded}</option>
            </Select>
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder={p.searchPlaceholder}
              className="w-48"
            />
          </div>
        </div>
      </CardHeader>
      {list.isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner size={24} label={t.common.loading} />
        </div>
      ) : list.isError || !list.data ? (
        <CardDescription>{p.loadError}</CardDescription>
      ) : list.data.items.length === 0 ? (
        <EmptyState title={p.transactionsCard} description={p.filterAll} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-default text-start text-xs text-text-muted">
                  <th className="py-2 pe-4 text-start font-normal">{p.txReference}</th>
                  <th className="py-2 pe-4 text-start font-normal">{p.txPurpose}</th>
                  <th className="py-2 pe-4 text-start font-normal">{p.txSubject}</th>
                  <th className="py-2 pe-4 text-start font-normal">{p.listAmount}</th>
                  <th className="py-2 pe-4 text-start font-normal">{p.txStatus}</th>
                  <th className="py-2 text-start font-normal">{p.txCreated}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((item) => (
                  <tr key={item.id} className="border-b border-border-subtle last:border-0" title={item.failureReason ?? undefined}>
                    <td className="py-2 pe-4 font-mono text-xs">{item.reference ?? '—'}</td>
                    <td className="py-2 pe-4">
                      <Badge variant={PURPOSE_VARIANT[item.purpose]}>{purposeLabel[item.purpose]}</Badge>
                    </td>
                    <td className="py-2 pe-4">{transactionSubject(item)}</td>
                    <td className="py-2 pe-4 whitespace-nowrap">
                      {toman(item.amount, locale)} {p.irt}
                    </td>
                    <td className="py-2 pe-4">
                      <Badge variant={STATUS_VARIANT[item.status]}>{statusLabel[item.status]}</Badge>
                    </td>
                    <td className="py-2 whitespace-nowrap">{formatDate(item.createdAt, locale)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {list.data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
                {t.common.back}
              </Button>
              <span className="text-xs text-text-muted">
                {page} / {list.data.totalPages}
              </span>
              <Button variant="outline" size="sm" disabled={page >= list.data.totalPages} onClick={() => setPage((v) => v + 1)}>
                {t.common.next}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

/** Staff: gateway status and the record of payments. */
export default function AdminPaymentsPage() {
  const { t } = useLocale();
  useDocumentTitle(t.payments.adminTitle);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={t.payments.adminTitle}
        className="mb-0"
        actions={
          <Link to="/admin/payment-links" className="app-key inline-flex h-9 items-center gap-1.5 px-3.5 text-body font-medium">
            <Link2 className="size-4" aria-hidden="true" />
            {t.payLinks.title}
          </Link>
        }
      />
      <GatewayStatusCard />
      <TransactionsCard />
    </div>
  );
}
