import { SavedToAccount } from '@/components/account/SavedToAccount';
import { diagnoseUpload, logUploadFailure } from '@/lib/uploadError';
import { IDLE, UploadStatus, type UploadState } from '@/components/ui/UploadStatus';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, ChevronDown, Copy, FileUp, Paperclip, X } from 'lucide-react';
import { DOCUMENT_ACCEPT } from '@/api/payments';
import { useSubmitProjectRequest } from '@/api/projects';
import { useLocale } from '@/i18n/LocaleProvider';
import { useAuth } from '@/contexts/AuthProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { DateField } from '@/components/ui/DateField';
import { Select } from '@/components/ui/Select';
import { TextArea } from '@/components/ui/TextArea';
import { formatThousands, normalizePersianDigits } from '@/lib/persian';
import type { ProjectRequestPayload, ProjectType } from '@/types/project';
import type { RangeKind } from '@/components/studio/Live';
import { PageHeader } from '@/components/ui/PageHeader';

const MAX_FILES = 8;
const MAX_FILE_MB = 10;
const MAX_TOTAL_MB = 25;

const PROJECT_TYPES: ProjectType[] = [
  'NEW_BUILD',
  'REBUILD',
  'WEB_APP',
  'MOBILE_APP',
  'INTEGRATION',
  'DATA_PLATFORM',
  'AUTOMATION',
  'MAINTENANCE',
  'CONSULTING',
  'OTHER',
];

type Errors = Record<string, string>;

/** What the cards of the range link to (`/start-project?package=`). */
const KINDS: Record<RangeKind, ProjectType> = {
  web: 'WEB_APP',
  mobile: 'MOBILE_APP',
  systems: 'NEW_BUILD',
  data: 'DATA_PLATFORM',
  ai: 'AUTOMATION',
  integration: 'INTEGRATION',
  design: 'NEW_BUILD',
  rescue: 'REBUILD',
};

/** The fixed packages of the pricing page, under the same parameter. */
const PACKAGES: Record<string, { titleKey?: 'pkg1Title' | 'pkg2Title' | 'pkg3Title'; projectType: ProjectType }> = {
  'shop-website': { titleKey: 'pkg1Title', projectType: 'WEB_APP' },
  'ordering-inventory': { titleKey: 'pkg2Title', projectType: 'MOBILE_APP' },
  'custom-integration': { titleKey: 'pkg3Title', projectType: 'NEW_BUILD' },
  custom: { projectType: 'NEW_BUILD' },
};

/** Digits only, for the money inputs. Stored unformatted, displayed grouped. */
const digitsOnly = (value: string) => normalizePersianDigits(value).replace(/\D/g, '');

/**
 * The first step: what do you need, who are you, what number do we call.
 *
 * Three answers and it is sent. Everything that makes a proposal exact (budget,
 * deadline, documents) is folded under one heading for the reader who has it
 * ready; for everybody else it is what the call is for.
 */
export default function StartProjectPage() {
  const { t } = useLocale();
  const s = t.studio;
  useDocumentTitle(t.project.seoTitle, { description: t.seo.startProject });
  const submit = useSubmitProjectRequest();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const asked = searchParams.get('package') ?? '';
  const kind = Object.hasOwn(KINDS, asked) ? (asked as RangeKind) : undefined;
  const chosen = kind ? { titleKey: undefined, projectType: KINDS[kind] } : PACKAGES[asked];

  const [form, setForm] = useState({
    summary: searchParams.get('need')?.slice(0, 500) ?? (kind ? `${s.kinds[kind].title}: ${s.kinds[kind].name}` : chosen?.titleKey ? t.home[chosen.titleKey] : ''),
    // Unset until typed in: a signed-in reader's own details stand here.
    contactName: undefined as string | undefined,
    phone: undefined as string | undefined,
    email: undefined as string | undefined,
    organizationName: '',
    projectType: chosen?.projectType ?? ('NEW_BUILD' as ProjectType),
    deadlineAt: '',
    budgetMin: '',
    budgetMax: '',
    ndaRequired: false,
  });
  const contactName = form.contactName ?? (user ? `${user.firstName} ${user.lastName}`.trim() : '');
  const phone = form.phone ?? user?.phone ?? '';
  const email = form.email ?? user?.email ?? '';

  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [upload, setUpload] = useState<UploadState>(IDLE);
  const [result, setResult] = useState<{ trackingCode: string; attachmentCount: number } | null>(null);
  const [copied, setCopied] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key as string] ? { ...prev, [key as string]: '' } : prev));
  };

  function addFiles(incoming: FileList | null) {
    if (!incoming) return;
    const next = [...files];
    const rejected: string[] = [];

    for (const file of Array.from(incoming)) {
      if (next.length >= MAX_FILES) {
        rejected.push(t.project.fileTooMany);
        break;
      }
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        rejected.push(`${file.name}: ${t.project.fileTooBig}`);
        continue;
      }
      next.push(file);
    }

    const total = next.reduce((sum, f) => sum + f.size, 0);
    if (total > MAX_TOTAL_MB * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, files: t.project.filesTooBig }));
      return;
    }

    setFiles(next);
    setErrors((prev) => ({ ...prev, files: rejected[0] ?? '' }));
  }

  /**
   * Client-side validation mirrors the server's schema. The server is still the
   * authority; this only saves a round trip and puts the message next to the
   * field that caused it.
   */
  function validate(): string | undefined {
    const next: Errors = {};
    if (form.summary.trim().length < 10) next.summary = s.errNeed;
    if (contactName.trim().length < 2) next.contactName = t.project.errRequired;
    if (digitsOnly(phone).length < 10) next.phone = t.project.errPhone;
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) next.email = t.project.errEmail;
    if (form.budgetMin && form.budgetMax && BigInt(form.budgetMin) > BigInt(form.budgetMax)) {
      next.budgetMax = t.project.errBudgetOrder;
    }
    setErrors(next);
    if (next.email || next.budgetMax) setMoreOpen(true);
    return Object.keys(next)[0];
  }

  // The event is absent on a retry of a failed upload.
  async function handleSubmit(event?: React.FormEvent) {
    event?.preventDefault();
    const invalid = validate();
    if (invalid) {
      // After the fold has opened, if the field is inside it.
      requestAnimationFrame(() => document.getElementById(invalid)?.focus());
      return;
    }

    const payload: ProjectRequestPayload = {
      summary: form.summary.trim(),
      contactName: contactName.trim(),
      phone: digitsOnly(phone),
      email: email.trim() || undefined,
      organizationName: form.organizationName.trim() || undefined,
      projectType: form.projectType,
      deadlineAt: form.deadlineAt || undefined,
      budgetMin: form.budgetMin || undefined,
      budgetMax: form.budgetMax || undefined,
      ndaRequired: form.ndaRequired,
    };

    // Several files go out as one request, so the bar is for the batch. The
    // status line names the batch rather than pretending to be one file.
    const batch =
      files.length > 0
        ? new File([], files.length === 1 ? files[0].name : t.upload.batch.replace('{count}', String(files.length)), {
            type: 'application/octet-stream',
          })
        : null;
    const total = files.reduce((sum, file) => sum + file.size, 0);
    // A File built from [] reports size 0; the status line should show what is
    // actually being sent.
    const shown = batch ? Object.defineProperty(batch, 'size', { value: total }) : null;

    if (shown) setUpload({ phase: 'uploading', percent: 0, file: shown });

    try {
      const res = await submit.mutateAsync({
        payload,
        files,
        onProgress: (percent) =>
          setUpload((prev) => ({
            ...prev,
            phase: percent >= 100 ? 'finishing' : 'uploading',
            percent,
            file: shown,
          })),
      });
      setUpload(IDLE);
      setResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      const diagnosis = diagnoseUpload(error, t, shown);
      logUploadFailure('project-attachments', diagnosis, error);
      if (shown) setUpload({ phase: 'error', percent: 0, file: shown, error: diagnosis });
      setErrors({ submit: diagnosis.message });
    }
  }

  if (result) {
    return (
      <div className="page-frame page-frame-reading">
        <AnimatedSection>
          <Card className="text-center">
            <CheckCircle2 className="mx-auto mb-4 size-12 text-brand-green-600 dark:text-brand-green-400" aria-hidden="true" />
            <h1 className="detail-title">{s.sentTitle}</h1>
            <p className="mx-auto mt-3 max-w-md text-text-secondary">{s.sentBody}</p>

            <div className="mx-auto mt-6 max-w-xs aura-card aura-card--sm p-4">
              <p className="text-xs text-text-muted">{t.project.trackingCode}</p>
              <p className="ltr mt-1 text-2xl font-semibold tracking-[0.3em] text-text-primary">
                {result.trackingCode}
              </p>
              <SavedToAccount code={result.trackingCode} />
              <Button
                type="button"
                variant="secondary"
                className="mt-3 w-full"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(result.trackingCode);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                <Copy className="size-4" />
                {copied ? t.project.copied : t.project.copy}
              </Button>
            </div>

            {result.attachmentCount > 0 && (
              <p className="mt-4 text-sm text-text-muted">
                {t.project.attachedCount.replace('{n}', String(result.attachmentCount))}
              </p>
            )}

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/track">
                <Button variant="outline">{t.project.goTrack}</Button>
              </Link>
              <Link to="/">
                <Button variant="ghost">{t.project.goHome}</Button>
              </Link>
            </div>
          </Card>
        </AnimatedSection>
      </div>
    );
  }

  return (
    <div className="page-frame page-frame-reading">
      <PageHeader size="hero" title={s.startTitle} subtitle={s.startBody} className="mb-8" />

      <form onSubmit={handleSubmit} noValidate>
        <Card className="flex flex-col gap-6 p-6 sm:p-8">
          <FormField label={s.startNeed} htmlFor="summary" error={errors.summary}>
            <TextArea
              id="summary"
              rows={3}
              maxLength={5000}
              placeholder={s.needIdeas[0]}
              value={form.summary}
              invalid={!!errors.summary}
              onChange={(e) => set('summary', e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <FormField label={t.project.contactName} htmlFor="contactName" error={errors.contactName}>
              <Input
                id="contactName"
                autoComplete="name"
                value={contactName}
                invalid={!!errors.contactName}
                onChange={(e) => set('contactName', e.target.value)}
              />
            </FormField>
            <FormField label={t.project.phone} htmlFor="phone" error={errors.phone} hint={s.startCall}>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                dir="ltr"
                placeholder="09121234567"
                className="ltr text-start"
                value={phone}
                invalid={!!errors.phone}
                onChange={(e) => set('phone', normalizePersianDigits(e.target.value))}
              />
            </FormField>
          </div>

          <details
            open={moreOpen}
            onToggle={(e) => setMoreOpen(e.currentTarget.open)}
            className="group border-y border-border-default"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block font-semibold text-text-primary">{s.startMore}</span>
                <span className="block text-sm text-text-muted">{s.startMoreHint}</span>
              </span>
              <ChevronDown className="size-5 shrink-0 text-text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="flex flex-col gap-5 pb-6 pt-2">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <FormField label={t.project.email} htmlFor="email" error={errors.email}>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    dir="ltr"
                    className="ltr text-start"
                    value={email}
                    invalid={!!errors.email}
                    onChange={(e) => set('email', e.target.value)}
                  />
                </FormField>
                <FormField label={t.project.organization} htmlFor="organizationName">
                  <Input
                    id="organizationName"
                    autoComplete="organization"
                    value={form.organizationName}
                    onChange={(e) => set('organizationName', e.target.value)}
                  />
                </FormField>
                <FormField label={t.project.projectType} htmlFor="projectType">
                  <Select
                    id="projectType"
                    value={form.projectType}
                    onChange={(e) => set('projectType', e.target.value as ProjectType)}
                  >
                    {PROJECT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t.project.types[type]}
                      </option>
                    ))}
                  </Select>
                </FormField>
                <FormField label={t.project.deadline} htmlFor="deadlineAt">
                  <DateField id="deadlineAt" value={form.deadlineAt} onChange={(next) => set('deadlineAt', next)} />
                </FormField>
                <MoneyField
                  id="budgetMin"
                  label={t.project.budgetMin}
                  value={form.budgetMin}
                  currency={t.project.currency}
                  onChange={(v) => set('budgetMin', v)}
                />
                <MoneyField
                  id="budgetMax"
                  label={t.project.budgetMax}
                  value={form.budgetMax}
                  error={errors.budgetMax}
                  currency={t.project.currency}
                  onChange={(v) => set('budgetMax', v)}
                />
              </div>

          <label
                htmlFor="files"
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-border-default p-6 text-center transition-colors hover:border-accent-text"
              >
                <FileUp className="size-6 text-accent-text" aria-hidden="true" />
                <span className="text-sm font-medium text-text-primary">{t.project.chooseFiles}</span>
                <span className="text-xs text-text-muted">{t.project.fileRules}</span>
                <input
                  id="files"
                  type="file"
                  multiple
                  accept={DOCUMENT_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>

              {errors.files && (
                <p className="text-xs text-status-error" role="alert">
                  {errors.files}
                </p>
              )}

              {files.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {files.map((file, index) => (
                    <li
                      key={`${file.name}-${index}`}
                      className="flex items-center gap-3 rounded-lg border border-border-default p-2.5 text-sm"
                    >
                      <Paperclip className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-text-primary">{file.name}</span>
                      <span className="shrink-0 text-xs text-text-muted">
                        {(file.size / 1024).toFixed(0)} KB
                      </span>
                      <button
                        type="button"
                        aria-label={t.project.removeFile}
                        onClick={() => setFiles(files.filter((_, i) => i !== index))}
                        className="shrink-0 text-text-muted hover:text-brand-red-500"
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

          <label className="flex items-center gap-2 text-sm text-text-secondary">
                <input
                  type="checkbox"
                  checked={form.ndaRequired}
                  onChange={(e) => set('ndaRequired', e.target.checked)}
                  className="size-4 accent-[var(--color-accent-text)]"
                />
                {t.project.nda}
              </label>
            </div>
          </details>

          {upload.phase !== 'idle' && <UploadStatus state={upload} onRetry={() => void handleSubmit()} />}

          {errors.submit && (
            <p className="rounded-lg border border-status-error-border bg-status-error-bg p-3 text-sm text-status-error" role="alert">
              {errors.submit}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <Button type="submit" size="lg" isLoading={submit.isPending}>
              {s.startSubmit}
            </Button>
            <p className="text-sm text-text-muted">{s.needNote}</p>
          </div>
        </Card>
      </form>
    </div>
  );
}

/** Grouped for reading, unformatted in state — the wire wants plain digits. */
function MoneyField({
  id,
  label,
  value,
  error,
  currency,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  currency: string;
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <div className="relative">
        <Input
          id={id}
          inputMode="numeric"
          dir="ltr"
          className="ltr text-start pe-14"
          value={formatThousands(value)}
          invalid={!!error}
          onChange={(e) => onChange(digitsOnly(e.target.value))}
        />
        <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-xs text-text-muted">
          {currency}
        </span>
      </div>
    </FormField>
  );
}
