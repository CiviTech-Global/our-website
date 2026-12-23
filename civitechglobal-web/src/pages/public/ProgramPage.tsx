import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { CheckCircle2 } from 'lucide-react';
import { useEnroll, useMyEnrollments, useProgram, type ProgramDetail } from '@/api/programs';
import { useAuth } from '@/contexts/AuthProvider';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiAssetSrc } from '@/lib/apiAsset';
import { apiMessage } from '@/lib/apiMessage';
import { ProgramFacts, ProgramPrice } from '@/components/programs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { TextArea } from '@/components/ui/TextArea';
import { SeatBadge } from './ProgramsPage';

/** One program, and registering in it. */
export default function ProgramPage() {
  const { t } = useLocale();
  const p = t.programs;
  const { slug = '' } = useParams();
  const { data: program, isLoading } = useProgram(slug);
  useDocumentTitle(program?.title ?? p.title, { description: program?.summary ?? t.seo.programs });

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner label={t.common.loading} />
      </div>
    );
  }

  const back = (
    <Link to="/programs" className="text-sm font-medium text-accent-text hover:underline">
      {p.backToList}
    </Link>
  );
  if (!program) {
    return (
      <div className="page-frame page-frame-reading">
        <EmptyState title={p.notFound} action={back} />
      </div>
    );
  }

  return (
    <div className="page-frame">
      {back}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <article className="min-w-0">
          {program.coverUrl && (
            <img src={apiAssetSrc(program.coverUrl)} alt="" className="mb-6 aspect-video w-full rounded-xl border border-border-default object-cover" />
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="info">{p.kinds[program.kind]}</Badge>
            <Badge>{p.formats[program.format]}</Badge>
            <SeatBadge program={program} />
          </div>
          <h1 className="detail-title">{program.title}</h1>
          <p className="mt-4 text-base leading-8 text-text-secondary">{program.summary}</p>
          {program.description && (
            <p className="mt-6 whitespace-pre-line text-sm leading-7 text-text-primary">{program.description}</p>
          )}
        </article>

        <aside>
          <Card className="flex flex-col gap-5">
            <p className="text-2xl font-bold text-accent-text">
              <ProgramPrice price={program.price} />
            </p>
            <ProgramFacts program={program} muted="text-xs text-text-muted" className="grid grid-cols-2 gap-4 text-sm text-text-primary" />
            <Register program={program} />
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Register({ program }: { program: ProgramDetail }) {
  const { t } = useLocale();
  const p = t.programs;
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const enroll = useEnroll(program.slug);
  const { data: mine } = useMyEnrollments(isAuthenticated);
  const [form, setForm] = useState<{ fullName: string; phone: string; note: string } | null>(null);

  const own = mine?.find((row) => row.program.id === program.id);
  if (own?.status === 'CONFIRMED') {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-brand-green-600 dark:text-brand-green-400">
        <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
        {p.registered}
      </p>
    );
  }
  if (own?.payCode) {
    const code = own.payCode;
    return <Button onClick={() => navigate(`/pay?code=${encodeURIComponent(code)}`)}>{p.payNow}</Button>;
  }
  // The badge above already says why.
  if (!program.canRegister) return null;
  if (!isAuthenticated) {
    return <Button onClick={() => navigate('/login', { state: { from: location } })}>{p.loginToRegister}</Button>;
  }

  const values = form ?? {
    fullName: user ? `${user.firstName} ${user.lastName}`.trim() : '',
    phone: user?.phone ?? '',
    note: '',
  };
  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setForm({ ...values, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const { payCode } = await enroll.mutateAsync({
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        ...(values.note.trim() ? { note: values.note.trim() } : {}),
      });
      if (payCode) navigate(`/pay?code=${encodeURIComponent(payCode)}`);
    } catch {
      // Shown under the form.
    }
  }

  const paid = program.price !== '0';
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 border-t border-border-default pt-5">
      <FormField label={p.fullName} htmlFor="enroll-name">
        <Input id="enroll-name" required minLength={2} maxLength={120} autoComplete="name" value={values.fullName} onChange={set('fullName')} />
      </FormField>
      <FormField label={p.phone} htmlFor="enroll-phone">
        <Input id="enroll-phone" required type="tel" className="ltr" autoComplete="tel" value={values.phone} onChange={set('phone')} />
      </FormField>
      <FormField label={p.note} htmlFor="enroll-note">
        <TextArea id="enroll-note" rows={2} maxLength={1000} value={values.note} onChange={set('note')} />
      </FormField>
      {paid && <p className="text-xs leading-6 text-text-secondary">{p.holdNote}</p>}
      {enroll.isError && (
        <p role="alert" className="text-sm text-brand-red-500">
          {apiMessage(enroll.error, t.common.error)}
        </p>
      )}
      <Button type="submit" isLoading={enroll.isPending}>
        {paid ? p.registerAndPay : p.register}
      </Button>
    </form>
  );
}
