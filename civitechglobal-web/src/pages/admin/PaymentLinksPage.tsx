import { useDeferredValue, useState, type FormEvent } from 'react';
import { ExternalLink, FileText, Link2, Plus, Trash2, TriangleAlert } from 'lucide-react';
import {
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

  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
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
          <Button type="button" onClick={() => setCreating(true)}>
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

      {creating && <NewLink onClose={() => setCreating(false)} />}
      {openId && <LinkDetails id={openId} onClose={() => setOpenId(null)} />}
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
        {item.customerFiles > 0 && (
          <span>
            {l.customerFiles}: {count(item.customerFiles, locale)}
          </span>
        )}
        <span className="ms-auto flex flex-wrap gap-2">
          {item.state === 'ACTIVE' && <CopyLink url={item.payUrl} />}
          <Button type="button" size="sm" variant="outline" onClick={onOpen}>
            {l.details}
          </Button>
        </span>
      </div>
    </Card>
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

function NewLink({ onClose }: { onClose: () => void }) {
  const { t } = useLocale();
  const l = t.payLinks;
  const { showToast } = useToast();
  const create = useCreatePaymentRequest();
  const upload = useUploadFeedback('payment-link');
  const [form, setForm] = useState({
    title: '',
    amount: '',
    description: '',
    customerName: '',
    customerPhone: '',
    validity: '48',
    beneficiaryIban: '',
    beneficiaryName: '',
  });
  const [payee, setPayee] = useState<FoundPayee | null>(null);
  const [allowUploads, setAllowUploads] = useState(true);
  const [files, setFiles] = useState<File[]>([]);
  const [issued, setIssued] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const link: CreatePaymentRequestInput = {
      title: form.title.trim(),
      amount: toLatinDigits(form.amount).replace(/\D/g, ''),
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
      setIssued(result.payUrl);
    } catch (error) {
      if (files.length > 0) upload.fail(error);
      showToast(apiMessage(error, t.payments.createError), 'error');
    }
  }

  if (issued) {
    return (
      <Modal isOpen onClose={onClose} title={l.newLink}>
        <p className="text-body text-app-text">{l.created}</p>
        <p className="ltr mt-3 select-all break-all rounded bg-app-fill p-3 font-mono text-body text-app-text">{issued}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <CopyLink url={issued} />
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
          <FormField label={l.price} htmlFor="link-amount">
            <Input id="link-amount" required inputMode="numeric" className="ltr" value={form.amount} onChange={set('amount')} />
          </FormField>
          <FormField label={l.validity} htmlFor="link-validity">
            <ValiditySelect
              id="link-validity"
              value={form.validity}
              onChange={(validity) => setForm((prev) => ({ ...prev, validity }))}
            />
          </FormField>
        </div>
        <FormField label={l.description} htmlFor="link-description">
          <TextArea id="link-description" rows={4} maxLength={1000} value={form.description} onChange={set('description')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={l.customerName} htmlFor="link-name" hint={l.customerHint}>
            <Input id="link-name" maxLength={120} value={form.customerName} onChange={set('customerName')} />
          </FormField>
          <FormField label={l.customerPhone} htmlFor="link-phone">
            <Input id="link-phone" inputMode="tel" className="ltr" maxLength={30} value={form.customerPhone} onChange={set('customerPhone')} />
          </FormField>
        </div>
        <FormField label={l.documents} htmlFor="link-files" hint={t.pay.uploadHint}>
          <Input id="link-files" type="file" multiple onChange={(e) => setFiles([...(e.target.files ?? [])])} />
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
        <PayeePicker value={payee} onChange={setPayee} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t.payments.billShebaLabel} htmlFor="link-sheba">
            <Input id="link-sheba" className="ltr" maxLength={40} value={form.beneficiaryIban} onChange={set('beneficiaryIban')} />
          </FormField>
          <FormField label={t.payments.billBeneficiaryLabel} htmlFor="link-beneficiary">
            <Input id="link-beneficiary" maxLength={120} value={form.beneficiaryName} onChange={set('beneficiaryName')} />
          </FormField>
        </div>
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

function LinkDetails({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useLocale();
  const { data, isError } = usePaymentRequestDetail(id);
  return (
    <Modal isOpen onClose={onClose} title={data?.title ?? t.payLinks.details}>
      {data ? (
        <LinkBody link={data} />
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

function LinkBody({ link }: { link: PaymentRequestDetail }) {
  const { t, locale } = useLocale();
  const l = t.payLinks;
  const { showToast } = useToast();
  const update = useUpdatePaymentRequest(link.id);
  const addFiles = useAddPaymentFiles(link.id);
  const removeFile = useRemovePaymentFile(link.id);
  const [validity, setValidity] = useState('48');
  const [preview, setPreview] = useState<PaymentFile | null>(null);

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
            {!fromCustomer && (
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
      </div>

      {link.description && <p className="whitespace-pre-line text-body text-app-text-3">{link.description}</p>}
      <p className="text-label text-app-text-4">
        {[link.customerName, link.customerPhone, link.createdByName, formatDate(link.createdAt, locale)]
          .filter(Boolean)
          .join(' · ')}
      </p>

      <div className="flex flex-wrap gap-2">
        <CopyLink url={link.payUrl} />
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
