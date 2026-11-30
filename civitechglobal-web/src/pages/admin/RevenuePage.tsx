import { useState } from 'react';
import { HandCoins } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate } from '@/i18n/utils';
import { useToast } from '@/contexts/ToastContext';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiMessage } from '@/lib/apiMessage';
import { toman } from '@/lib/planFormat';
import { moneyDigits } from '@/lib/leadClose';
import {
  REVENUE_STREAMS,
  useRecordRevenue,
  useRevenueList,
  useTrialBalance,
  type RevenueStream,
} from '@/api/revenue';
import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';

/**
 * Staff: the revenue record and the books. The automatic producers (a won
 * insurance lead, a paid order) write here on their own; this page is for the
 * money that arrives by hand — a software invoice paid by transfer — and for
 * watching the ledger prove itself: debits equal credits, or something
 * reached the tables that should not have.
 */

interface EntryFormState {
  stream: RevenueStream;
  amount: string;
  businessId: string;
  userId: string;
  description: string;
  occurredAt: string;
}

const EMPTY_FORM: EntryFormState = {
  stream: 'SOFTWARE',
  amount: '',
  businessId: '',
  userId: '',
  description: '',
  occurredAt: '',
};

function RecordRevenueCard() {
  const { t } = useLocale();
  const r = t.revenue;
  const { showToast } = useToast();
  const [form, setForm] = useState<EntryFormState>(EMPTY_FORM);
  const record = useRecordRevenue();

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const amount = moneyDigits(form.amount);
    if (!amount) {
      showToast(r.amountInvalid, 'error');
      return;
    }
    try {
      await record.mutateAsync({
        stream: form.stream,
        amount,
        ...(form.businessId.trim() ? { businessId: form.businessId.trim() } : {}),
        ...(form.userId.trim() ? { userId: form.userId.trim() } : {}),
        ...(form.description.trim() ? { description: form.description.trim() } : {}),
        ...(form.occurredAt ? { occurredAt: new Date(form.occurredAt).toISOString() } : {}),
      });
      setForm(EMPTY_FORM);
      showToast(r.recorded, 'success');
    } catch (error) {
      showToast(apiMessage(error, r.recordError), 'error');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{r.recordTitle}</CardTitle>
        <CardDescription>{r.recordHint}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label={r.streamLabel} htmlFor="rev-stream">
          <Select
            id="rev-stream"
            value={form.stream}
            onChange={(e) => setForm((prev) => ({ ...prev, stream: e.target.value as RevenueStream }))}
          >
            {REVENUE_STREAMS.map((stream) => (
              <option key={stream} value={stream}>
                {r.streams[stream]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={r.amountLabel} htmlFor="rev-amount">
          <Input
            id="rev-amount"
            value={form.amount}
            onChange={(e) => setForm((prev) => ({ ...prev, amount: e.target.value }))}
            inputMode="numeric"
            className="ltr"
            required
          />
        </FormField>
        <FormField label={r.businessIdLabel} htmlFor="rev-business">
          <Input
            id="rev-business"
            value={form.businessId}
            onChange={(e) => setForm((prev) => ({ ...prev, businessId: e.target.value }))}
            className="ltr"
            maxLength={40}
          />
        </FormField>
        <FormField label={r.userIdLabel} htmlFor="rev-user">
          <Input
            id="rev-user"
            value={form.userId}
            onChange={(e) => setForm((prev) => ({ ...prev, userId: e.target.value }))}
            className="ltr"
            maxLength={40}
          />
        </FormField>
        <FormField label={r.descriptionLabel} htmlFor="rev-description">
          <Input
            id="rev-description"
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            maxLength={1000}
          />
        </FormField>
        <FormField label={r.occurredAtLabel} htmlFor="rev-occurred">
          <Input
            id="rev-occurred"
            type="date"
            value={form.occurredAt}
            onChange={(e) => setForm((prev) => ({ ...prev, occurredAt: e.target.value }))}
            className="ltr text-start"
          />
        </FormField>
        <div className="sm:col-span-2">
          <Button type="submit" isLoading={record.isPending} className="w-full sm:w-fit">
            <HandCoins className="size-4" aria-hidden="true" />
            {record.isPending ? r.recording : r.recordButton}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function RevenueListCard() {
  const { t, locale } = useLocale();
  const r = t.revenue;
  const [page, setPage] = useState(1);
  const [stream, setStream] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const list = useRevenueList({
    page,
    pageSize: 20,
    stream: (stream || undefined) as RevenueStream | undefined,
    from: from || undefined,
    to: to || undefined,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{r.listTitle}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={stream}
              onChange={(e) => {
                setStream(e.target.value);
                setPage(1);
              }}
              aria-label={r.filterStream}
            >
              <option value="">{r.filterAll}</option>
              {REVENUE_STREAMS.map((value) => (
                <option key={value} value={value}>
                  {r.streams[value]}
                </option>
              ))}
            </Select>
            <Input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              aria-label={r.fromLabel}
              className="ltr w-40"
            />
            <Input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              aria-label={r.toLabel}
              className="ltr w-40"
            />
          </div>
        </div>
      </CardHeader>
      {list.isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner size={24} label={t.common.loading} />
        </div>
      ) : list.isError || !list.data ? (
        <CardDescription>{r.loadError}</CardDescription>
      ) : list.data.items.length === 0 ? (
        <EmptyState title={r.listTitle} description={r.empty} />
      ) : (
        <>
          {/* The totals ride with the list they summarise: what this filter's
              rows add up to, overall and per stream. */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant="success">
              {r.totalLabel}: {toman(list.data.totals.amount, locale)} {r.irt}
            </Badge>
            {list.data.totals.byStream.map((row) => (
              <Badge key={row.stream} variant="default">
                {r.streams[row.stream]}: {toman(row.amount, locale)} {r.irt}
              </Badge>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border-default text-start text-xs text-text-muted">
                  <th className="py-2 pe-4 text-start font-normal">{r.listDate}</th>
                  <th className="py-2 pe-4 text-start font-normal">{r.listStream}</th>
                  <th className="py-2 pe-4 text-start font-normal">{r.listAmount}</th>
                  <th className="py-2 pe-4 text-start font-normal">{r.listSource}</th>
                  <th className="py-2 pe-4 text-start font-normal">{r.listSubject}</th>
                  <th className="py-2 pe-4 text-start font-normal">{r.listDescription}</th>
                  <th className="py-2 text-start font-normal">{r.listRecordedBy}</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((item) => (
                  <tr key={item.id} className="border-b border-border-subtle last:border-0">
                    <td className="py-2 pe-4 whitespace-nowrap">{formatDate(item.occurredAt, locale)}</td>
                    <td className="py-2 pe-4">{r.streams[item.stream]}</td>
                    <td className="py-2 pe-4 whitespace-nowrap">
                      {toman(item.amount, locale)} {r.irt}
                    </td>
                    <td className="py-2 pe-4">{item.source}</td>
                    <td className="py-2 pe-4">{item.business?.name ?? item.userName ?? '—'}</td>
                    <td className="max-w-56 truncate py-2 pe-4" title={item.description ?? undefined}>
                      {item.description ?? '—'}
                    </td>
                    <td className="py-2">{item.recordedBy ?? '—'}</td>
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
              <Button
                variant="outline"
                size="sm"
                disabled={page >= list.data.totalPages}
                onClick={() => setPage((v) => v + 1)}
              >
                {t.common.next}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

function TrialBalanceCard() {
  const { t, locale } = useLocale();
  const r = t.revenue;
  const trial = useTrialBalance();
  // formatMoney groups the digits; the sign of a balance (debits minus
  // credits — negative on a liability or revenue account) is carried beside it.
  const signed = (value: string) => `${value.startsWith('-') ? '−' : ''}${toman(value, locale)}`;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>{r.trialTitle}</CardTitle>
            <CardDescription>{r.trialSubtitle}</CardDescription>
          </div>
          {trial.data && (
            <Badge variant={trial.data.balanced ? 'success' : 'danger'}>
              {trial.data.balanced ? r.balancedBadge : r.unbalancedBadge}
            </Badge>
          )}
        </div>
      </CardHeader>
      {trial.isLoading ? (
        <div className="flex justify-center py-6">
          <Spinner size={24} label={t.common.loading} />
        </div>
      ) : trial.isError || !trial.data ? (
        <CardDescription>{r.loadError}</CardDescription>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border-default text-start text-xs text-text-muted">
                <th className="py-2 pe-4 text-start font-normal">{r.trialAccount}</th>
                <th className="py-2 pe-4 text-start font-normal">{r.trialType}</th>
                <th className="py-2 pe-4 text-start font-normal">{r.trialDebits}</th>
                <th className="py-2 pe-4 text-start font-normal">{r.trialCredits}</th>
                <th className="py-2 text-start font-normal">{r.trialBalance}</th>
              </tr>
            </thead>
            <tbody>
              {trial.data.accounts.map((account) => (
                <tr key={account.code} className="border-b border-border-subtle last:border-0">
                  <td className="py-2 pe-4">
                    {account.name} <span className="ltr font-mono text-xs text-text-muted">{account.code}</span>
                  </td>
                  <td className="py-2 pe-4">{r.accountTypes[account.type]}</td>
                  <td className="py-2 pe-4 whitespace-nowrap">{toman(account.debits, locale)}</td>
                  <td className="py-2 pe-4 whitespace-nowrap">{toman(account.credits, locale)}</td>
                  <td className="py-2 whitespace-nowrap">{signed(account.balance)}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="py-2 pe-4">{r.trialTotal}</td>
                <td className="py-2 pe-4" />
                <td className="py-2 pe-4 whitespace-nowrap">{toman(trial.data.totalDebits, locale)}</td>
                <td className="py-2 pe-4 whitespace-nowrap">{toman(trial.data.totalCredits, locale)}</td>
                <td className="py-2" />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

/** Staff: manual revenue entry, the revenue record, and the ledger's proof. */
export default function AdminRevenuePage() {
  const { t } = useLocale();
  useDocumentTitle(t.revenue.adminTitle);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t.revenue.adminTitle} description={t.revenue.subtitle} className="mb-0" />
      <RecordRevenueCard />
      <RevenueListCard />
      <TrialBalanceCard />
    </div>
  );
}
