import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { School } from 'lucide-react';
import { useCancelMyEnrollment, useMyEnrollments, type MyEnrollment } from '@/api/programs';
import { useLocale } from '@/i18n/LocaleProvider';
import { formatDateTime } from '@/i18n/utils';
import { useToast } from '@/contexts/ToastContext';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiMessage } from '@/lib/apiMessage';
import { fill } from '@/lib/planFormat';
import { PageHeader } from '@/components/app/PageHeader';
import { ProgramFacts, ProgramPrice } from '@/components/programs';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';

/** What the member registered for, and what is still to pay. */
export default function MyProgramsPage() {
  const { t } = useLocale();
  const p = t.programs;
  useDocumentTitle(p.myTitle);
  const { data, isLoading, isError } = useMyEnrollments();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={p.myTitle} description={p.mySubtitle} className="mb-0" />
      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {isError && <EmptyState title={t.errors.networkError} />}
      {data?.length === 0 && (
        <EmptyState
          icon={<School className="size-8" />}
          title={p.myEmpty}
          action={
            <Link to="/programs" className="font-medium text-app-primary hover:underline">
              {p.backToList}
            </Link>
          }
        />
      )}
      <ul className="flex flex-col gap-3">
        {data?.map((row) => (
          <li key={row.id}>
            <Row row={row} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({ row }: { row: MyEnrollment }) {
  const { t, locale } = useLocale();
  const p = t.programs;
  const { showToast } = useToast();
  const navigate = useNavigate();
  const cancel = useCancelMyEnrollment();
  const [asking, setAsking] = useState(false);

  const page = `/programs/${encodeURIComponent(row.program.slug)}`;
  // A paid place is settled with us, not by a button.
  const canCancel = !row.lapsed && (row.status === 'PENDING_PAYMENT' || (row.status === 'CONFIRMED' && row.price === '0'));
  const canReturn = (row.lapsed || row.status === 'CANCELLED') && row.program.status === 'OPEN';

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={page} className="font-medium text-app-text hover:underline">
            {row.program.title}
          </Link>
          <p className="mt-0.5 text-label text-app-text-4">
            {p.kinds[row.program.kind]} · {p.formats[row.program.format]} · <ProgramPrice price={row.price} />
          </p>
        </div>
        <Badge variant={row.lapsed ? 'default' : row.status === 'CONFIRMED' ? 'success' : row.status === 'CANCELLED' ? 'default' : 'warning'}>
          {row.lapsed ? p.lapsed : p.enrollmentStatuses[row.status]}
        </Badge>
      </div>

      {row.status !== 'CANCELLED' && (
        <ProgramFacts program={row.program} muted="text-label text-app-text-4" className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-body text-app-text" />
      )}
      {row.payBefore && (
        <p className="mt-3 text-body text-app-text-3">{fill(p.payBefore, { date: formatDateTime(row.payBefore, locale) })}</p>
      )}

      {(row.payCode || canCancel || canReturn) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {row.payCode && (
            <Button type="button" onClick={() => navigate(`/pay?code=${encodeURIComponent(row.payCode!)}`)}>
              {p.payNow}
            </Button>
          )}
          {canReturn && (
            <Button type="button" variant="outline" onClick={() => navigate(page)}>
              {p.registerAgain}
            </Button>
          )}
          {canCancel && !asking && (
            <Button type="button" variant="ghost" onClick={() => setAsking(true)}>
              {p.cancelMine}
            </Button>
          )}
          {asking && (
            <>
              <span className="text-body text-app-text-3">{p.cancelConfirm}</span>
              <Button
                type="button"
                variant="danger"
                isLoading={cancel.isPending}
                onClick={async () => {
                  try {
                    await cancel.mutateAsync(row.id);
                    setAsking(false);
                  } catch (error) {
                    showToast(apiMessage(error, t.common.error), 'error');
                  }
                }}
              >
                {p.cancelMine}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
                {t.common.back}
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
