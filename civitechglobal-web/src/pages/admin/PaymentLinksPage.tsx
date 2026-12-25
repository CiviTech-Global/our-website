import { Fragment, useDeferredValue, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { Copy, Eye, ExternalLink, FileText, Link2, Pencil, Plus, Share2, Trash2, TriangleAlert } from 'lucide-react';
import {
  DOCUMENT_ACCEPT,
  PAYMENT_LINK_STATES,
  paymentFilePath,
  useAddPaymentFiles,
  useCreatePaymentRequest,
  usePaymentConfig,
  usePaymentRequestDetail,
  usePaymentRequestList,
  useRemovePaymentFile,
  useUpdatePaymentRequest,
  type CreatePaymentRequestInput,
  type PaymentFile,
  type PaymentLinkState,
  type PaymentRequestDetail,
  type PaymentRequestListItem,
} from '@/api/payments';
import { usePayeeSearch, type FoundPayee } from '@/api/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate, formatDateTime, toLatinDigits } from '@/i18n/utils';
import { useToast } from '@/contexts/ToastContext';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiMessage } from '@/lib/apiMessage';
import { formatBytes } from '@/lib/formatBytes';
import { formatThousands } from '@/lib/persian';
import { count, fill, toman } from '@/lib/planFormat';
import { useListControls } from '@/lib/useListControls';
import { useUploadFeedback } from '@/lib/useUploadFeedback';
import { PageHeader } from '@/components/app/PageHeader';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilePreview } from '@/components/ui/FilePreview';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ListToolbar } from '@/components/ui/ListToolbar';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { TextArea } from '@/components/ui/TextArea';
import { UploadStatus } from '@/components/ui/UploadStatus';

const PAGE_SIZE = 20;

const STATE_VARIANT: Record<PaymentLinkState, BadgeVariant> = {
  ACTIVE: 'info',
  PAID: 'success',
  EXPIRED: 'warning',
  CANCELLED: 'default',
};

/** What the validity menus offer, in hours; '' is no end. */
const VALIDITY = ['24', '48', '72', '168', '720', ''];

/**
 * Staff: a page made for one customer, with its own price, description and
 * documents, that works for a limited time and is paid at the gateway. The
 * customer's side is the public /pay page.
 */
export default function PaymentLinksPage() {
  const { t } = useLocale();
  const l = t.payLinks;
  useDocumentTitle(l.title);

  // What the new-link form starts with: nothing, or another link's details.
  const [draft, setDraft] = useState<Partial<LinkForm> | null>(null);
  // In the address, so a notification can open the link it is about.
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const setOpenId = (id: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('open', id);
        else next.delete('open');
        return next;
      },
      { replace: true },
    );
  const controls = useListControls({ pageSize: PAGE_SIZE, filters: { state: '' } });
  const config = usePaymentConfig();
  const { data, isLoading, isError } = usePaymentRequestList({
    page: controls.page,
    pageSize: PAGE_SIZE,
    search: controls.search || undefined,
    state: controls.filters.state || undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={l.title}
        description={l.subtitle}
        className="mb-0"
        actions={
          <Button type="button" onClick={() => setDraft({})}>
            <Plus className="size-4" aria-hidden="true" />
            {l.newLink}
          </Button>
        }
      />

      {config.data?.testMerchant && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded border border-status-warning-border bg-status-warning-bg p-3 text-body text-app-text"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-status-warning" aria-hidden="true" />
          {l.testWarning}
        </p>
      )}

      <ListToolbar
        controls={controls}
        searchPlaceholder={l.search}
        total={data?.total}
        isLoading={isLoading}
        filters={
          <Select
            className="w-44"
            value={controls.filters.state}
            aria-label={l.filterState}
            onChange={(e) => controls.setFilter('state', e.target.value)}
          >
            <option value="">{t.payments.filterAll}</option>
            {PAYMENT_LINK_STATES.map((state) => (
              <option key={state} value={state}>
                {l.states[state]}
              </option>
            ))}
          </Select>
        }
      />

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {isError && <EmptyState title={t.payments.loadError} />}
      {data?.items.length === 0 && (
        <EmptyState
          icon={<Link2 className="size-8" />}
          title={controls.activeCount > 0 ? t.list.noResults : l.empty}
        />
      )}

      <ul className="flex flex-col gap-3">
        {data?.items.map((item) => (
          <li key={item.id}>
            <LinkRow item={item} onOpen={() => setOpenId(item.id)} />
          </li>
        ))}
      </ul>

      {(data?.totalPages ?? 1) > 1 && (
        <Pagination page={controls.page} totalPages={data?.totalPages ?? 1} onPageChange={controls.setPage} />
      )}

      {draft && <NewLink start={draft} onClose={() => setDraft(null)} />}
      {openId && (
        <LinkDetails
          id={openId}
          onClose={() => setOpenId(null)}
          onSimilar={(from) => {
            setOpenId(null);
            setDraft(from);
          }}
        />
      )}
    </div>
  );
}

function LinkRow({ item, onOpen }: { item: PaymentRequestListItem; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const l = t.payLinks;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-app-text">{item.title}</p>
          <p className="mt-0.5 text-label text-app-text-4">
            {[item.customerName, item.customerPhone].filter(Boolean).join(' · ')}{' '}
            <span className="ltr font-mono">{item.code}</span>
          </p>
        </div>
        <Badge variant={STATE_VARIANT[item.state]}>{l.states[item.state]}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-body text-app-text-3">
        <span className="font-medium text-app-text">
          {toman(item.amount, locale)} {t.payments.irt}
        </span>
        {item.paidAt ? (
          <span>{formatDateTime(item.paidAt, locale)}</span>
        ) : (
          item.expiresAt && <span>{fill(l.until, { date: formatDateTime(item.expiresAt, locale) })}</span>
        )}
        {item.state === 'ACTIVE' && <Opened at={item.openedAt} />}
        {item.customerFiles > 0 && (
          <span>
            {l.customerFiles}: {count(item.customerFiles, locale)}
          </span>
        )}
        <span className="ms-auto flex flex-wrap gap-2">
          {item.state === 'ACTIVE' && (
            <>
              <ShareLink link={item} />
              <CopyLink url={item.payUrl} />
            </>
          )}
          <Button type="button" size="sm" variant="outline" onClick={onOpen}>
            {l.details}
          </Button>
        </span>
      </div>
    </Card>
  );
}

/** Whether the customer has looked at the page, which is when to call them. */
function Opened({ at }: { at: string | null }) {
  const { t, locale } = useLocale();
  return (
    <span className={at ? 'inline-flex items-center gap-1.5 text-app-text' : 'inline-flex items-center gap-1.5'}>
      <Eye className="size-4" aria-hidden="true" />
      {at ? fill(t.payLinks.opened, { date: formatDateTime(at, locale) }) : t.payLinks.notOpened}
    </span>
  );
}

/**
 * A message ready to send: what it is for, how much, until when, and the link.
 * The device's own share sheet where there is one, the clipboard elsewhere.
 */
function ShareLink({ link }: { link: { title: string; amount: string; expiresAt: string | null; payUrl: string } }) {
  const { t, locale } = useLocale();
  const { showToast } = useToast();
  async function share() {
    const text = [
      link.title,
      `${toman(link.amount, locale)} ${t.payments.irt}`,
      link.expiresAt && fill(t.payLinks.until, { date: formatDateTime(link.expiresAt, locale) }),
    ]
      .filter(Boolean)
      .join('\n');
    try {
      if (navigator.share) return await navigator.share({ text, url: link.payUrl });
      await navigator.clipboard.writeText(`${text}\n${link.payUrl}`);
      showToast(t.payments.copied, 'success');
    } catch (error) {
      // Closing the share sheet is a decision, not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) showToast(link.payUrl, 'info');
    }
  }
  return (
    <Button type="button" size="sm" onClick={() => void share()}>
      <Share2 className="size-4" aria-hidden="true" />
      {t.payLinks.share}
    </Button>
  );
}

function CopyLink({ url }: { url: string }) {
  const { t } = useLocale();
  const { showToast } = useToast();
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          showToast(t.payments.copied, 'success');
        } catch {
          showToast(url, 'info');
        }
      }}
    >
      <Link2 className="size-4" aria-hidden="true" />
      {t.payments.copyButton}
    </Button>
  );
}

function ValiditySelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const { t, locale } = useLocale();
  const l = t.payLinks;
  const label = (hours: string) => {
    if (!hours) return l.noEnd;
    const value = Number(hours);
    return value <= 72
      ? fill(l.hours, { count: count(value, locale) })
      : fill(l.days, { count: count(value / 24, locale) });
  };
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {VALIDITY.map((hours) => (
        <option key={hours} value={hours}>
          {label(hours)}
        </option>
      ))}
    </Select>
  );
}

/** What the customer is told and asked: shared by a new link and an edited one. */
interface LinkForm {
  title: string;
  amount: string;
  description: string;
  customerName: string;
  customerPhone: string;
}

const EMPTY_FORM: LinkForm = { title: '', amount: '', description: '', customerName: '', customerPhone: '' };

const digits = (value: string) => toLatinDigits(value).replace(/\D/g, '');

/**
 * The price, grouped as it is typed, with the same sum in rials under it: a
 * missing zero is the mistake that costs the most here.
 */
function PriceField({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (value: string) => void }) {
  const { t, locale } = useLocale();
  const l = t.payLinks;
  const hint = disabled
    ? l.priceFixed
    : value
      ? fill(l.rials, { toman: toman(value, locale), rial: toman(`${value}0`, locale) })
      : undefined;
  return (
    <FormField label={l.price} htmlFor="link-amount" hint={hint}>
      <Input
        id="link-amount"
        required
        disabled={disabled}
        inputMode="numeric"
        className="ltr"
        value={formatThousands(value)}
        onChange={(e) => onChange(digits(e.target.value).slice(0, 15))}
      />
    </FormField>
  );
}

function CustomerFields({ form, set }: { form: LinkForm; set: (key: keyof LinkForm, value: string) => void }) {
  const l = useLocale().t.payLinks;
  return (
    <>
      <FormField label={l.description} htmlFor="link-description">
        <TextArea id="link-description" rows={4} maxLength={1000} value={form.description} onChange={(e) => set('description', e.target.value)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={l.customerName} htmlFor="link-name" hint={l.customerHint}>
          <Input id="link-name" maxLength={120} value={form.customerName} onChange={(e) => set('customerName', e.target.value)} />
        </FormField>
        <FormField label={l.customerPhone} htmlFor="link-phone">
          <Input id="link-phone" inputMode="tel" className="ltr" maxLength={30} value={form.customerPhone} onChange={(e) => set('customerPhone', e.target.value)} />
        </FormField>
      </div>
    </>
  );
}

/** Correct a link that is not paid yet. */
function EditLink({ link, onDone }: { link: PaymentRequestDetail; onDone: () => void }) {
  const { t } = useLocale();
  const l = t.payLinks;
  const { showToast } = useToast();
  const update = useUpdatePaymentRequest(link.id);
  const [form, setForm] = useState<LinkForm>(() => formOf(link));
  const set = (key: keyof LinkForm, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { amount, ...rest } = form;
    try {
      await update.mutateAsync(link.priceOpen ? { ...rest, amount } : rest);
      showToast(l.saved, 'success');
      onDone();
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <FormField label={l.service} htmlFor="link-title">
        <Input id="link-title" required minLength={3} maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} />
      </FormField>
      <PriceField value={form.amount} disabled={!link.priceOpen} onChange={(amount) => set('amount', amount)} />
      <CustomerFields form={form} set={set} />
      <div className="flex gap-2">
        <Button type="submit" isLoading={update.isPending}>
          {t.common.save}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  );
}

const formOf = (link: PaymentRequestDetail): LinkForm => ({
  title: link.title,
  amount: link.amount,
  description: link.description ?? '',
  customerName: link.customerName ?? '',
  customerPhone: link.customerPhone ?? '',
});

function NewLink({ start, onClose }: { start: Partial<LinkForm>; onClose: () => void }) {
  const { t } = useLocale();
  const l = t.payLinks;
  const { showToast } = useToast();
  const create = useCreatePaymentRequest();
  const upload = useUploadFeedback('payment-link');
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    ...start,
    validity: '48',
    beneficiaryIban: '',
    beneficiaryName: '',
  });
  const [payee, setPayee] = useState<FoundPayee | null>(null);
  const [allowUploads, setAllowUploads] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [issued, setIssued] = useState<{ title: string; amount: string; expiresAt: string | null; payUrl: string } | null>(null);
  const set = (key: 'title' | 'beneficiaryIban' | 'beneficiaryName') => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const link: CreatePaymentRequestInput = {
      title: form.title.trim(),
      amount: form.amount,
      allowUploads,
    };
    if (payee) link.payee = `${payee.kind}:${payee.id}`;
    if (form.validity) link.expiresInHours = Number(form.validity);
    for (const key of ['description', 'customerName', 'customerPhone', 'beneficiaryIban', 'beneficiaryName'] as const) {
      if (form[key].trim()) link[key] = form[key].trim();
    }
    if (files.length > 0) upload.start(files);
    try {
      const result = await create.mutateAsync({ link, files, onProgress: upload.onProgress });
      upload.done();
      setIssued({ title: link.title, ...result });
    } catch (error) {
      if (files.length > 0) upload.fail(error);
      showToast(apiMessage(error, t.payments.createError), 'error');
    }
  }

  if (issued) {
    return (
      <Modal isOpen onClose={onClose} title={l.newLink}>
        <p className="text-body text-app-text">{l.created}</p>
        <p className="ltr mt-3 select-all break-all rounded bg-app-fill p-3 font-mono text-body text-app-text">{issued.payUrl}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <ShareLink link={issued} />
          <CopyLink url={issued.payUrl} />
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t.common.close}
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal isOpen onClose={onClose} title={l.newLink}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        <FormField label={l.service} htmlFor="link-title">
          <Input id="link-title" required minLength={3} maxLength={200} value={form.title} onChange={set('title')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <PriceField value={form.amount} onChange={(amount) => setForm((prev) => ({ ...prev, amount }))} />
          <FormField label={l.validity} htmlFor="link-validity">
            <ValiditySelect
              id="link-validity"
              value={form.validity}
              onChange={(validity) => setForm((prev) => ({ ...prev, validity }))}
            />
          </FormField>
        </div>
        <CustomerFields form={form} set={(key, value) => setForm((prev) => ({ ...prev, [key]: value }))} />
        <FormField label={l.documents} htmlFor="link-files" hint={t.pay.uploadHint}>
          <Input id="link-files" type="file" accept={DOCUMENT_ACCEPT} multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
          <UploadStatus state={upload.state} onRetry={() => void submit()} className="mt-3" />
        </FormField>
        <label className="flex items-center gap-2 text-body text-app-text-3">
          <input
            type="checkbox"
            className="size-4 rounded border-app-border"
            checked={allowUploads}
            onChange={(e) => setAllowUploads(e.target.checked)}
          />
          {l.allowUploads}
        </label>
        {/* Rare, so out of the way: most links are paid to the company alone. */}
        <details className="border-y border-app-border-light">
          <summary className="flex min-h-11 cursor-pointer items-center py-2 text-body font-medium text-app-text">{l.partner}</summary>
          <div className="flex flex-col gap-4 pb-4 pt-2">
        <PayeePicker value={payee} onChange={setPayee} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t.payments.billShebaLabel} htmlFor="link-sheba">
            <Input id="link-sheba" className="ltr" maxLength={40} value={form.beneficiaryIban} onChange={set('beneficiaryIban')} />
          </FormField>
          <FormField label={t.payments.billBeneficiaryLabel} htmlFor="link-beneficiary">
            <Input id="link-beneficiary" maxLength={120} value={form.beneficiaryName} onChange={set('beneficiaryName')} />
          </FormField>
        </div>
          </div>
        </details>
        <Button type="submit" isLoading={create.isPending} className="w-fit">
          {l.create}
        </Button>
      </form>
    </Modal>
  );
}

/** Whoever shares in the payment, found by name; their own wallet and Sheba are used. */
function PayeePicker({ value, onChange }: { value: FoundPayee | null; onChange: (payee: FoundPayee | null) => void }) {
  const { t } = useLocale();
  const c = t.crypto;
  const [term, setTerm] = useState('');
  const search = useDeferredValue(term.trim());
  const found = usePayeeSearch(search);
  const about = (payee: FoundPayee) => `${c.payeeKinds[payee.kind]} · ${payee.networks.length > 0 ? c.hasWallet : c.noWallet}`;

  if (value) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-app-border p-3">
        <div className="min-w-0">
          <p className="text-body font-medium text-app-text">{value.name}</p>
          <p className="text-label text-app-text-4">{about(value)}</p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>
          {c.clear}
        </Button>
      </div>
    );
  }
  return (
    <FormField label={c.sharedWith} htmlFor="link-payee" hint={c.sharedWithHint}>
      <Input id="link-payee" autoComplete="off" maxLength={80} value={term} onChange={(e) => setTerm(e.target.value)} />
      {search.length >= 2 && found.data && (
        <ul className="mt-1 max-h-56 divide-y divide-app-border overflow-y-auto rounded border border-app-border">
          {found.data.length === 0 && <li className="p-2.5 text-body text-app-text-3">{t.list.noResults}</li>}
          {found.data.map((payee) => (
            <li key={`${payee.kind}:${payee.id}`}>
              <button type="button" className="w-full p-2.5 text-start hover:bg-app-fill" onClick={() => onChange(payee)}>
                <span className="block text-body text-app-text">{payee.name}</span>
                <span className="block text-label text-app-text-4">{about(payee)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </FormField>
  );
}

/** Facts in one line. Each keeps its own direction, so a Latin name does not pull a Persian date apart. */
function Facts({ of }: { of: Array<string | null | undefined | false> }) {
  return of
    .filter((fact): fact is string => Boolean(fact))
    .map((fact, index) => (
      <Fragment key={index}>
        {index > 0 && ' · '}
        <bdi>{fact}</bdi>
      </Fragment>
    ));
}

function LinkDetails({ id, onClose, onSimilar }: { id: string; onClose: () => void; onSimilar: (from: LinkForm) => void }) {
  const { t } = useLocale();
  const { data, isError } = usePaymentRequestDetail(id);
  return (
    <Modal isOpen onClose={onClose} title={data?.title ?? t.payLinks.details}>
      {data ? (
        <LinkBody link={data} onSimilar={() => onSimilar(formOf(data))} />
      ) : isError ? (
        <EmptyState title={t.payments.loadError} />
      ) : (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
    </Modal>
  );
}

function LinkBody({ link, onSimilar }: { link: PaymentRequestDetail; onSimilar: () => void }) {
  const { t, locale } = useLocale();
  const l = t.payLinks;
  const { showToast } = useToast();
  const update = useUpdatePaymentRequest(link.id);
  const addFiles = useAddPaymentFiles(link.id);
  const removeFile = useRemovePaymentFile(link.id);
  const [validity, setValidity] = useState('48');
  const [preview, setPreview] = useState<PaymentFile | null>(null);
  const [editing, setEditing] = useState(false);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      showToast(l.saved, 'success');
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  const statusLabel = {
    SUCCEEDED: t.payments.stSucceeded,
    FAILED: t.payments.stFailed,
    PENDING: t.payments.stPending,
    CREATED: t.payments.stCreated,
    REFUNDED: t.payments.stRefunded,
  };

  const files = (fromCustomer: boolean) => {
    const shown = link.files.filter((file) => file.fromCustomer === fromCustomer);
    if (shown.length === 0) return <p className="text-body text-app-text-4">{l.noFiles}</p>;
    return (
      <ul className="flex flex-col gap-1.5">
        {shown.map((file) => (
          <li key={file.id} className="flex items-center gap-2 text-body">
            <FileText className="size-4 shrink-0 text-app-text-4" aria-hidden="true" />
            <button
              type="button"
              className="min-w-0 truncate text-start font-medium text-app-primary hover:underline"
              onClick={() => setPreview(file)}
            >
              {file.originalName}
            </button>
            <span className="shrink-0 text-label text-app-text-4">{formatBytes(file.sizeBytes, locale)}</span>
            {!fromCustomer && !link.paidAt && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`${l.removeFile}: ${file.originalName}`}
                disabled={removeFile.isPending}
                onClick={() => void run(() => removeFile.mutateAsync(file.id))}
              >
                <Trash2 className="size-4 text-status-error" aria-hidden="true" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    );
  };

  if (editing) return <EditLink link={link} onDone={() => setEditing(false)} />;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-body text-app-text-3">
        <Badge variant={STATE_VARIANT[link.state]}>{l.states[link.state]}</Badge>
        <span className="font-medium text-app-text">
          {toman(link.amount, locale)} {t.payments.irt}
        </span>
        {link.paidAt
          ? formatDateTime(link.paidAt, locale)
          : link.expiresAt && fill(l.until, { date: formatDateTime(link.expiresAt, locale) })}
        {!link.paidAt && <Opened at={link.openedAt} />}
      </div>

      {link.description && <p className="whitespace-pre-line text-body text-app-text-3">{link.description}</p>}
      <p className="text-label text-app-text-4">
        <Facts of={[link.customerName, link.customerPhone, link.createdByName, formatDate(link.createdAt, locale)]} />
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {link.state === 'ACTIVE' && <ShareLink link={link} />}
        <CopyLink url={link.payUrl} />
        {!link.paidAt && (
          <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
            <Pencil className="size-4" aria-hidden="true" />
            {l.edit}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={onSimilar}>
          <Copy className="size-4" aria-hidden="true" />
          {l.similar}
        </Button>
        <a
          href={link.payUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-body font-medium text-app-primary hover:underline"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          {l.openPage}
        </a>
      </div>

      <section className="flex flex-col gap-2">
        <h3 className="text-body font-semibold text-app-text">{l.customerFiles}</h3>
        {files(true)}
        <label className="flex items-center gap-2 text-body text-app-text-3">
          <input
            type="checkbox"
            className="size-4 rounded border-app-border"
            checked={link.allowUploads}
            disabled={update.isPending}
            onChange={(e) => void run(() => update.mutateAsync({ allowUploads: e.target.checked }))}
          />
          {l.allowUploads}
        </label>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-body font-semibold text-app-text">{l.yourFiles}</h3>
        {files(false)}
        <FormField label={l.addFiles} htmlFor="detail-files">
          <Input
            id="detail-files"
            type="file"
            accept={DOCUMENT_ACCEPT}
            multiple
            disabled={addFiles.isPending}
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])];
              e.target.value = '';
              if (picked.length > 0) void run(() => addFiles.mutateAsync(picked));
            }}
          />
        </FormField>
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-body font-semibold text-app-text">{l.attempts}</h3>
        {link.intents.length === 0 ? (
          <p className="text-body text-app-text-4">{l.noAttempts}</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-body text-app-text-3">
            {link.intents.map((intent) => (
              <li key={intent.id} className="flex flex-wrap items-center gap-2">
                <Badge variant={intent.status === 'SUCCEEDED' ? 'success' : intent.status === 'FAILED' ? 'danger' : 'default'}>
                  {statusLabel[intent.status]}
                </Badge>
                <span>{formatDateTime(intent.createdAt, locale)}</span>
                {intent.reference && <span className="ltr font-mono text-label">{intent.reference}</span>}
                {intent.failureReason && <span className="text-label">{intent.failureReason}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {link.history.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-body font-semibold text-app-text">{l.history}</h3>
          <ul className="flex flex-col gap-1.5 text-body text-app-text-3">
            {link.history.map((entry) => (
              <li key={entry.id}>
                <Facts
                  of={[
                  l.changes[entry.action.replace('payment_link.', '') as keyof typeof l.changes] ?? entry.action,
                  entry.meta?.amountTo && [entry.meta.amountFrom ?? '0', entry.meta.amountTo].map((amount) => toman(amount, locale)).join(locale === 'fa' ? ' ← ' : ' → '),
                  entry.meta?.names?.join(' / '),
                  entry.by,
                  formatDateTime(entry.createdAt, locale),
                  ]}
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-wrap items-end gap-2 border-t border-app-border-light pt-4">
        <div className="w-44">
          <FormField label={l.extend} htmlFor="detail-validity">
            <ValiditySelect id="detail-validity" value={validity} onChange={setValidity} />
          </FormField>
        </div>
        <Button
          type="button"
          variant="outline"
          isLoading={update.isPending}
          onClick={() => void run(() => update.mutateAsync({ expiresInHours: validity ? Number(validity) : null }))}
        >
          {t.common.save}
        </Button>
        {!link.paidAt && (
          <Button
            type="button"
            variant={link.state === 'CANCELLED' ? 'outline' : 'danger'}
            disabled={update.isPending}
            onClick={() => void run(() => update.mutateAsync({ cancelled: link.state !== 'CANCELLED' }))}
          >
            {link.state === 'CANCELLED' ? l.reopen : l.cancel}
          </Button>
        )}
      </section>

      {preview && (
        <FilePreview
          url={paymentFilePath(link.id, preview.id)}
          filename={preview.originalName}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
