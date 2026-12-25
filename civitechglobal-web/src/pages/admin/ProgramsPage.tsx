import { useState, type FormEvent } from 'react';
import { GraduationCap, Pencil, Plus, Trash2, Users } from 'lucide-react';
import {
  PROGRAM_FORMATS,
  PROGRAM_KINDS,
  PROGRAM_STATUSES,
  useAdminPrograms,
  useDecideEnrollment,
  useDeleteProgram,
  useProgramEnrollments,
  useSaveProgram,
  type AdminEnrollment,
  type AdminProgram,
  type ProgramFormat,
  type ProgramKind,
  type ProgramStatus,
} from '@/api/programs';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDate, toLatinDigits } from '@/i18n/utils';
import { useToast } from '@/contexts/ToastContext';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiMessage } from '@/lib/apiMessage';
import { count, fill } from '@/lib/planFormat';
import { useListControls } from '@/lib/useListControls';
import { useUploadFeedback } from '@/lib/useUploadFeedback';
import { PageHeader } from '@/components/app/PageHeader';
import { ProgramPrice } from '@/components/programs';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DateField } from '@/components/ui/DateField';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ListToolbar } from '@/components/ui/ListToolbar';
import { Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Pagination';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { StaffImage } from '@/components/ui/StaffImage';
import { TextArea } from '@/components/ui/TextArea';
import { UploadStatus } from '@/components/ui/UploadStatus';

const PAGE_SIZE = 20;

const STATUS_VARIANT: Record<ProgramStatus, BadgeVariant> = {
  DRAFT: 'default',
  OPEN: 'success',
  CLOSED: 'warning',
  ARCHIVED: 'default',
};

/** Staff: courses, internships and the rest, and who registered in them. */
export default function AdminProgramsPage() {
  const { t } = useLocale();
  const p = t.programs;
  useDocumentTitle(p.title);

  const controls = useListControls({ pageSize: PAGE_SIZE, filters: { kind: '', status: '' } });
  const { data, isLoading, isError } = useAdminPrograms({
    page: controls.page,
    pageSize: PAGE_SIZE,
    search: controls.search || undefined,
    kind: controls.filters.kind || undefined,
    status: controls.filters.status || undefined,
  });
  const [editing, setEditing] = useState<AdminProgram | 'new' | null>(null);
  const [people, setPeople] = useState<AdminProgram | null>(null);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={p.title}
        description={p.adminSubtitle}
        className="mb-0"
        actions={
          <Button type="button" onClick={() => setEditing('new')}>
            <Plus className="size-4" aria-hidden="true" />
            {p.add}
          </Button>
        }
      />

      <ListToolbar
        controls={controls}
        searchPlaceholder={p.adminSearch}
        total={data?.total}
        isLoading={isLoading}
        filters={
          <>
            <Select className="w-36" value={controls.filters.kind} aria-label={p.kind} onChange={(e) => controls.setFilter('kind', e.target.value)}>
              <option value="">{p.all}</option>
              {PROGRAM_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {p.kinds[kind]}
                </option>
              ))}
            </Select>
            <Select className="w-44" value={controls.filters.status} aria-label={p.status} onChange={(e) => controls.setFilter('status', e.target.value)}>
              <option value="">{p.all}</option>
              {PROGRAM_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {p.statuses[status]}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {isError && <EmptyState title={t.errors.networkError} />}
      {data?.items.length === 0 && (
        <EmptyState
          icon={<GraduationCap className="size-8" />}
          title={controls.activeCount > 0 ? t.list.noResults : p.adminEmpty}
        />
      )}

      <ul className="flex flex-col gap-3">
        {data?.items.map((program) => (
          <li key={program.id}>
            <ProgramRow program={program} onEdit={() => setEditing(program)} onPeople={() => setPeople(program)} />
          </li>
        ))}
      </ul>

      {(data?.totalPages ?? 1) > 1 && (
        <Pagination page={controls.page} totalPages={data?.totalPages ?? 1} onPageChange={controls.setPage} />
      )}

      {editing && <ProgramForm program={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {people && <Registrations program={people} onClose={() => setPeople(null)} />}
    </div>
  );
}

function ProgramRow({ program, onEdit, onPeople }: { program: AdminProgram; onEdit: () => void; onPeople: () => void }) {
  const { t, locale } = useLocale();
  const p = t.programs;
  const { showToast } = useToast();
  const remove = useDeleteProgram();
  const [confirming, setConfirming] = useState(false);

  return (
    <Card className={program.status === 'ARCHIVED' ? 'opacity-85' : undefined}>
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded border border-app-border-light bg-app-fill">
          <StaffImage
            path={program.coverUrl?.replace('/programs/', '/programs/admin/') ?? null}
            alt=""
            className="size-full object-cover"
            fallback={<GraduationCap className="size-6 text-app-text-4" aria-hidden="true" />}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-medium text-app-text">
            {program.title}
            <Badge variant={STATUS_VARIANT[program.status]}>{p.statuses[program.status]}</Badge>
          </p>
          <p className="text-label text-app-text-4">
            {p.kinds[program.kind]} · <ProgramPrice price={program.price} />
            {program.startsAt && ` · ${formatDate(program.startsAt, locale)}`}
            {program.capacity !== null &&
              ` · ${p.capacity}: ${count(program.seatsTaken, locale)}/${count(program.capacity, locale)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onPeople}>
            <Users className="size-4" aria-hidden="true" />
            {fill(p.registrations, { count: count(program.enrollmentCount, locale) })}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="size-4" aria-hidden="true" />
            {t.common.edit}
          </Button>
          {/* With registrations it is a record: it is archived, not deleted. */}
          {program.enrollmentCount === 0 && (
            <Button type="button" size="sm" variant="ghost" aria-label={t.common.delete} onClick={() => setConfirming(true)}>
              <Trash2 className="size-4 text-status-error" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-app-border-light pt-3">
          <p className="text-body text-app-text-3">{p.deleteConfirm}</p>
          <Button
            type="button"
            size="sm"
            variant="danger"
            isLoading={remove.isPending}
            onClick={async () => {
              try {
                await remove.mutateAsync(program.id);
              } catch (error) {
                showToast(apiMessage(error, t.common.error), 'error');
              }
            }}
          >
            {t.common.delete}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            {t.common.cancel}
          </Button>
        </div>
      )}
    </Card>
  );
}

const day = (iso: string | null | undefined) => iso?.slice(0, 10) ?? '';

function ProgramForm({ program, onClose }: { program: AdminProgram | null; onClose: () => void }) {
  const { t } = useLocale();
  const p = t.programs;
  const { showToast } = useToast();
  const save = useSaveProgram();
  const upload = useUploadFeedback('program-cover');
  const [cover, setCover] = useState<File | null>(null);
  const [form, setForm] = useState({
    title: program?.title ?? '',
    kind: (program?.kind ?? 'COURSE') as ProgramKind,
    format: (program?.format ?? 'ONLINE') as ProgramFormat,
    status: (program?.status ?? 'DRAFT') as ProgramStatus,
    summary: program?.summary ?? '',
    description: program?.description ?? '',
    instructor: program?.instructor ?? '',
    location: program?.location ?? '',
    schedule: program?.schedule ?? '',
    startsAt: day(program?.startsAt),
    endsAt: day(program?.endsAt),
    registrationClosesAt: day(program?.registrationClosesAt),
    price: program?.price ?? '',
    capacity: program?.capacity?.toString() ?? '',
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const digits = (value: string) => toLatinDigits(value).replace(/\D/g, '');

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    const capacity = digits(form.capacity);
    try {
      await save.mutateAsync({
        id: program?.id,
        payload: { ...form, price: digits(form.price), capacity: capacity ? Number(capacity) : null },
        cover,
        onProgress: upload.onProgress,
      });
      upload.done();
      showToast(p.saved, 'success');
      onClose();
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  const text = (key: 'title' | 'instructor' | 'location' | 'schedule', label: string, required = false) => (
    <FormField label={label} htmlFor={`program-${key}`}>
      <Input id={`program-${key}`} required={required} maxLength={160} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </FormField>
  );
  const date = (key: 'startsAt' | 'endsAt' | 'registrationClosesAt', label: string, min?: string) => (
    <FormField label={label} htmlFor={`program-${key}`}>
      <DateField id={`program-${key}`} value={form[key]} min={min} onChange={(value) => set(key, value)} />
    </FormField>
  );

  return (
    <Modal isOpen onClose={onClose} title={program ? p.edit : p.add}>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {text('title', p.name, true)}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={p.kind} htmlFor="program-kind">
            <Select id="program-kind" value={form.kind} onChange={(e) => set('kind', e.target.value as ProgramKind)}>
              {PROGRAM_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {p.kinds[kind]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={p.format} htmlFor="program-format">
            <Select id="program-format" value={form.format} onChange={(e) => set('format', e.target.value as ProgramFormat)}>
              {PROGRAM_FORMATS.map((format) => (
                <option key={format} value={format}>
                  {p.formats[format]}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={p.priceField} htmlFor="program-price" hint={p.priceHint}>
            <Input id="program-price" required inputMode="numeric" className="ltr" value={form.price} onChange={(e) => set('price', e.target.value)} />
          </FormField>
          <FormField label={p.capacity} htmlFor="program-capacity" hint={p.capacityHint}>
            <Input id="program-capacity" inputMode="numeric" className="ltr" value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
          </FormField>
        </div>
        <FormField label={p.status} htmlFor="program-status" hint={p.statusHint}>
          <Select id="program-status" value={form.status} onChange={(e) => set('status', e.target.value as ProgramStatus)}>
            {PROGRAM_STATUSES.map((status) => (
              <option key={status} value={status}>
                {p.statuses[status]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={p.summary} htmlFor="program-summary">
          <TextArea id="program-summary" required minLength={10} maxLength={400} rows={2} value={form.summary} onChange={(e) => set('summary', e.target.value)} />
        </FormField>
        <FormField label={p.description} htmlFor="program-description">
          <TextArea id="program-description" rows={6} maxLength={8000} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('instructor', p.instructor)}
          {text('schedule', p.schedule)}
          {text('location', p.location)}
          {date('registrationClosesAt', p.closesAt)}
          {date('startsAt', p.startsAt)}
          {date('endsAt', p.endsAt, form.startsAt || undefined)}
        </div>
        <FormField label={p.cover} htmlFor="program-cover" hint={program?.coverUrl ? t.showcase.imageReplaceHint : t.showcase.imageHint}>
          <Input
            id="program-cover"
            type="file"
            accept=".png,.jpg,.jpeg,.webp"
            onChange={(e) => void upload.pickImage(e.target.files?.[0] ?? null).then(setCover)}
          />
          <UploadStatus state={upload.state} onRetry={() => void submit()} className="mt-3" />
        </FormField>
        <div className="flex gap-2">
          <Button type="submit" isLoading={save.isPending}>
            {t.common.save}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t.common.cancel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Registrations({ program, onClose }: { program: AdminProgram; onClose: () => void }) {
  const { t } = useLocale();
  const p = t.programs;
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useProgramEnrollments(program.id, { search: search.trim() || undefined, page });

  return (
    <Modal isOpen onClose={onClose} title={program.title} className="max-w-3xl">
      <Input
        value={search}
        placeholder={p.searchRegistrations}
        aria-label={p.searchRegistrations}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
      />
      {isLoading && (
        <div className="flex justify-center py-12">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {data?.items.length === 0 && <EmptyState title={search ? t.list.noResults : p.registrationsEmpty} />}
      <ul className="mt-4 flex flex-col divide-y divide-app-border-light">
        {data?.items.map((row) => (
          <li key={row.id} className="py-3">
            <Registration row={row} />
          </li>
        ))}
      </ul>
      {(data?.totalPages ?? 1) > 1 && <Pagination page={page} totalPages={data?.totalPages ?? 1} onPageChange={setPage} />}
    </Modal>
  );
}

function Registration({ row }: { row: AdminEnrollment }) {
  const { t, locale } = useLocale();
  const p = t.programs;
  const { showToast } = useToast();
  const decide = useDecideEnrollment();
  const [asking, setAsking] = useState<'CONFIRMED' | 'CANCELLED' | null>(null);

  async function apply(status: 'CONFIRMED' | 'CANCELLED') {
    try {
      await decide.mutateAsync({ id: row.id, status });
      setAsking(null);
    } catch (error) {
      showToast(apiMessage(error, t.common.error), 'error');
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-app-text">{row.fullName}</p>
          <p className="text-label text-app-text-4">
            <span className="ltr">{row.phone}</span> · <span className="ltr">{row.email}</span> ·{' '}
            {formatDate(row.createdAt, locale)} · <ProgramPrice price={row.price} />
          </p>
          {row.note && <p className="mt-1 whitespace-pre-line text-body text-app-text-3">{row.note}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {row.paid && <Badge variant="success">{p.paidOnline}</Badge>}
          <Badge variant={row.status === 'CONFIRMED' ? 'success' : row.status === 'CANCELLED' || row.lapsed ? 'default' : 'warning'}>
            {row.lapsed ? p.lapsed : p.enrollmentStatuses[row.status]}
          </Badge>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {asking ? (
          <>
            <span className="text-body text-app-text-3">{asking === 'CONFIRMED' ? p.confirmByHandAsk : p.cancelByHandAsk}</span>
            <Button type="button" size="sm" isLoading={decide.isPending} onClick={() => void apply(asking)}>
              {asking === 'CONFIRMED' ? p.confirmByHand : p.cancelMine}
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAsking(null)}>
              {t.common.back}
            </Button>
          </>
        ) : (
          <>
            {row.status !== 'CONFIRMED' && (
              <Button type="button" size="sm" variant="outline" onClick={() => setAsking('CONFIRMED')}>
                {p.confirmByHand}
              </Button>
            )}
            {row.status !== 'CANCELLED' && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setAsking('CANCELLED')}>
                {p.cancelMine}
              </Button>
            )}
          </>
        )}
      </div>
    </>
  );
}
