import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { CreditCard, CheckCircle2, Clock3, FileDown, Printer, XCircle } from 'lucide-react';
import {
  useConfirmPaymentRequest,
  usePaymentRequestStatus,
  usePayPaymentRequest,
  DOCUMENT_ACCEPT,
  useSendPaymentFiles,
  type PaymentRequestStatus,
} from '@/api/payments';
import type { PayMethod } from '@/api/crypto';
import { CryptoPayButton } from '@/components/crypto';
import { useLocale } from '@/i18n/LocaleProvider';
import { LOCALE_TAGS } from '@/i18n/locales';
import { useDocumentTitle } from '@/lib/documentTitle';
import { formatMoney } from '@/lib/marketplace';
import { formatDate, formatDateTime } from '@/i18n/utils';
import { apiAssetSrc } from '@/lib/apiAsset';
import { apiMessage } from '@/lib/apiMessage';
import { formatBytes } from '@/lib/formatBytes';
import { fill } from '@/lib/planFormat';
import { useUploadFeedback } from '@/lib/useUploadFeedback';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { UploadStatus } from '@/components/ui/UploadStatus';
import { useToast } from '@/contexts/ToastContext';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';

/**
 * The payer's landing page for a staff-issued payment request.
 *
 * Arrives three ways: a staff-sent link (/pay?code=…), the gateway's callback
 * after an attempt (/pay?code=…&reference=… — the reference triggers one
 * idempotent confirm), or a payer refreshing either. When no code is present
 * at all there is nothing to draw, and the not-found state says so.
 *
 * A link may work for a limited time. Once it ends the page says so and shows
 * nothing of what was on it; a paid one keeps showing its receipt.
 */

export default function PayRequestPage() {
  const { t, locale } = useLocale();
  useDocumentTitle(t.pay.title);
  const [params, setParams] = useSearchParams();

  const code = params.get('code')?.trim().toUpperCase() || undefined;
  const reference = params.get('reference');

  const status = usePaymentRequestStatus(code);
  const pay = usePayPaymentRequest();
  const confirm = useConfirmPaymentRequest(code);

  // One confirm per reference, guarded against React's development
  // double-invoke the way the orders page guards it.
  const confirmed = useRef<string | null>(null);
  useEffect(() => {
    if (!reference || confirmed.current === reference) return;
    confirmed.current = reference;
    void confirm.mutateAsync(reference).finally(() => {
      const next = new URLSearchParams(params);
      next.delete('reference');
      setParams(next, { replace: true });
    });
  }, [reference, confirm, params, setParams]);

  const isError = Boolean(code) && !status.isFetching && status.isError;
  const request = status.data;
  // What the gateway said about the attempt this page came back from.
  const attempt = request?.paid ? undefined : confirm.data?.status;
  const ended = request?.state === 'EXPIRED' || request?.state === 'CANCELLED';

  async function handlePay(method: PayMethod) {
    if (!code) return;
    confirm.reset();
    try {
      const { redirectUrl } = await pay.mutateAsync({ code, locale, method });
      if (redirectUrl) window.location.assign(redirectUrl);
    } catch {
      // Its message is shown below. The page may simply have ended while open.
      void status.refetch();
    }
  }

  return (
    <div className="page-frame page-frame-reading">
      <AnimatedSection className="mb-8 text-center">
        <CreditCard className="mx-auto mb-3 size-10 text-accent-text" aria-hidden="true" />
        <h1 className="detail-title">{t.pay.title}</h1>
        <p className="mx-auto mt-3 max-w-md text-text-secondary">{t.pay.subtitle}</p>
      </AnimatedSection>

      {status.isLoading && (
        <div className="flex justify-center">
          <Spinner size={28} label={t.common.loading} />
        </div>
      )}

      {isError && (
        <EmptyState title={t.pay.notFoundTitle} description={t.pay.notFoundBody} />
      )}

      {request && ended && <EmptyState title={t.pay.expiredTitle} description={t.pay.expiredBody} />}

      {attempt === 'FAILED' && !ended && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-status-warning-border bg-status-warning-bg p-4 text-text-primary">
          <XCircle className="mt-0.5 size-5 shrink-0 text-status-warning" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t.pay.failedTitle}</p>
            <p className="mt-1 text-sm leading-6 text-text-secondary">{t.pay.failedBody}</p>
          </div>
        </div>
      )}

      {request && !ended && (
        <AnimatedSection>
          <Card glass className="print-sheet">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">{t.pay.codeLabel}</p>
                <p className="ltr font-mono text-base font-semibold tracking-widest text-text-primary">
                  {request.code}
                </p>
              </div>
              <Badge variant={request.paid ? 'success' : 'info'}>
                {request.paid ? t.pay.paidBadge : t.pay.unpaidBadge}
              </Badge>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-xs text-text-muted">{t.pay.subjectLabel}</dt>
                <dd className="mt-1 text-sm text-text-primary">{request.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.pay.amountLabel}</dt>
                <dd className="mt-1 text-sm font-semibold text-text-primary">
                  {formatMoney(request.amount, locale)} {t.pay.irt}
                </dd>
              </div>
              {request.paidAt && (
                <div>
                  <dt className="text-xs text-text-muted">{t.pay.paidAtLabel}</dt>
                  <dd className="mt-1 text-sm text-text-primary">{formatDate(request.paidAt, locale)}</dd>
                </div>
              )}
              {request.receipt && (
                <div>
                  <dt className="text-xs text-text-muted">{t.pay.receipt}</dt>
                  <dd className="ltr mt-1 break-all font-mono text-sm text-text-primary rtl:text-right">{request.receipt}</dd>
                </div>
              )}
            </dl>

            <Lines request={request} />

            {request.description && (
              <p className="mt-6 whitespace-pre-line border-t border-border-default pt-4 text-sm leading-7 text-text-secondary">
                {request.description}
              </p>
            )}

            <Documents request={request} />

            <div className="mt-6 border-t border-border-default pt-4">
              {!request.paid && request.expiresAt && (
                <p className="mb-3 flex items-center gap-2 text-sm text-text-secondary">
                  <Clock3 className="size-4 shrink-0" aria-hidden="true" />
                  {fill(t.pay.worksUntil, { date: formatDateTime(request.expiresAt, locale) })}
                </p>
              )}
              {request.paid ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm text-status-success">
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                    {t.pay.paidBody}
                  </p>
                  <Button variant="outline" size="sm" className="print:hidden" onClick={() => window.print()}>
                    <Printer className="size-4" aria-hidden="true" />
                    {t.pay.print}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-3">
                  <Button onClick={() => void handlePay('card')} isLoading={pay.isPending} className="w-full sm:w-fit">
                    {t.pay.payButton}
                  </Button>
                  <CryptoPayButton onClick={() => void handlePay('crypto')} disabled={pay.isPending} className="w-full sm:w-fit" />
                </div>
              )}
            </div>
          </Card>
        </AnimatedSection>
      )}

      {(confirm.isError || attempt === 'PENDING' || attempt === 'CREATED') && (
        <AnimatedSection className="mt-6">
          <Card>
            <div className="flex items-center gap-2 text-sm text-text-secondary">
              <Clock3 className="size-5 text-brand-amber-500 dark:text-brand-amber-400" aria-hidden="true" />
              {t.pay.pendingBody}
            </div>
          </Card>
        </AnimatedSection>
      )}

      {pay.isError && (
        <AnimatedSection className="mt-6">
          <Card>
            <div className="flex items-center gap-2 text-sm text-text-secondary">
              <XCircle className="size-5" aria-hidden="true" />
              {apiMessage(pay.error, t.pay.error)}
            </div>
          </Card>
        </AnimatedSection>
      )}
    </div>
  );
}

/** What the amount is made of, when staff billed it line by line. */
function Lines({ request }: { request: PaymentRequestStatus }) {
  const { t, locale } = useLocale();
  if (request.items.length === 0) return null;
  const rows = request.items.map((item) => ({
    label: item.quantity > 1 ? `${item.description} × ${item.quantity.toLocaleString(LOCALE_TAGS[locale])}` : item.description,
    amount: item.lineTotal,
  }));
  if (request.vatAmount && request.vatAmount !== '0') rows.push({ label: t.pay.vat, amount: request.vatAmount });
  return (
    <ul className="mt-6 divide-y divide-border-default border-t border-border-default">
      {rows.map((row, index) => (
        <li key={index} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
          <span className="text-text-secondary">{row.label}</span>
          <span className="whitespace-nowrap text-text-primary">
            {formatMoney(row.amount, locale)} {t.pay.irt}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The papers that go with the service: ours to download, theirs to send. */
function Documents({ request }: { request: PaymentRequestStatus }) {
  const { t, locale } = useLocale();
  const { showToast } = useToast();
  const send = useSendPaymentFiles(request.code);
  const upload = useUploadFeedback('payment-page');
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);

  if (request.files.length === 0 && !request.allowUploads) return null;

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (files.length === 0) return;
    upload.start(files);
    try {
      await send.mutateAsync({ files, onProgress: upload.onProgress });
      upload.done();
      setFiles([]);
      if (input.current) input.current.value = '';
      showToast(t.pay.uploaded, 'success');
    } catch (error) {
      upload.fail(error);
    }
  }

  return (
    <section className="mt-6 border-t border-border-default pt-4" aria-label={t.pay.documentsTitle}>
      {request.files.length > 0 && (
        <>
          <h2 className="text-sm font-semibold text-text-primary">{t.pay.documentsTitle}</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {request.files.map((file) => (
              <li key={file.id} className="flex flex-wrap items-center gap-2 text-sm">
                <FileDown className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
                <a
                  href={apiAssetSrc(`/payments/requests/${encodeURIComponent(request.code)}/files/${file.id}`)}
                  download={file.originalName}
                  className="min-w-0 break-all font-medium text-accent-text hover:underline"
                >
                  {file.originalName}
                </a>
                <span className="text-xs text-text-muted">{formatBytes(file.sizeBytes, locale)}</span>
                {file.fromCustomer && <Badge>{t.pay.fromYou}</Badge>}
              </li>
            ))}
          </ul>
        </>
      )}

      {request.allowUploads && (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-3 print:hidden">
          <FormField label={t.pay.uploadLabel} htmlFor="pay-files" hint={t.pay.uploadHint}>
            <Input
              id="pay-files"
              ref={input}
              type="file"
              accept={DOCUMENT_ACCEPT}
              multiple
              onChange={(e) => setFiles([...(e.target.files ?? [])])}
            />
          </FormField>
          <UploadStatus state={upload.state} onRetry={() => void submit()} />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            className="w-fit"
            disabled={files.length === 0}
            isLoading={send.isPending}
          >
            {t.pay.uploadButton}
          </Button>
        </form>
      )}
    </section>
  );
}
