import { Link } from 'react-router';
import { GraduationCap } from 'lucide-react';
import { PROGRAM_KINDS, usePrograms, type ProgramCard } from '@/api/programs';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { apiAssetSrc } from '@/lib/apiAsset';
import { count, fill } from '@/lib/planFormat';
import { useListControls } from '@/lib/useListControls';
import { cn } from '@/lib/utils';
import { ProgramFacts, ProgramPrice } from '@/components/programs';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Pagination } from '@/components/ui/Pagination';
import { Spinner } from '@/components/ui/Spinner';

/** The company's courses, internships, projects and workshops. */
export default function ProgramsPage() {
  const { t } = useLocale();
  const p = t.programs;
  useDocumentTitle(p.title, { description: t.seo.programs });

  const controls = useListControls({ filters: { kind: '' } });
  const kind = PROGRAM_KINDS.find((value) => value === controls.filters.kind);
  const { data, isLoading, isError } = usePrograms({ kind, page: controls.page });

  return (
    <div className="page-frame !pt-0">
      <header className="hero-canvas bagh-ground -mx-4 mb-10 px-4 pb-14 pt-12 text-center sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <AnimatedSection>
          <PageHeader size="hero" title={p.title} subtitle={p.subtitle} className="mb-0" />
        </AnimatedSection>
      </header>

      <div className="mb-8 flex justify-center">
        <div role="group" aria-label={t.common.filter} className="inline-flex flex-wrap justify-center gap-1 rounded-xl border border-border-default p-1">
          {[undefined, ...PROGRAM_KINDS].map((value) => (
            <button
              key={value ?? 'all'}
              type="button"
              aria-pressed={kind === value}
              onClick={() => controls.setFilter('kind', value ?? '')}
              className={cn(
                'rounded-lg px-4 py-2 text-sm font-medium transition-colors',
                kind === value ? 'bg-accent-soft text-accent-text' : 'text-text-secondary hover:text-text-primary',
              )}
            >
              {value ? p.kinds[value] : p.all}
            </button>
          ))}
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {isError && <EmptyState title={t.errors.networkError} />}
      {data?.items.length === 0 && <EmptyState icon={<GraduationCap className="size-8" />} title={p.empty} />}

      <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {data?.items.map((program) => (
          <li key={program.id}>
            <Tile program={program} />
          </li>
        ))}
      </ul>

      {(data?.totalPages ?? 1) > 1 && (
        <div className="mt-8">
          <Pagination page={controls.page} totalPages={data?.totalPages ?? 1} onPageChange={controls.setPage} />
        </div>
      )}
    </div>
  );
}

function Tile({ program }: { program: ProgramCard }) {
  const { t } = useLocale();
  const p = t.programs;
  return (
    <Card className="relative flex h-full flex-col overflow-hidden p-0 transition-colors focus-within:border-accent-text hover:border-accent-text">
      {program.coverUrl ? (
        <img
          src={apiAssetSrc(program.coverUrl)}
          alt=""
          loading="lazy"
          className="aspect-video w-full border-b border-border-default object-cover"
        />
      ) : (
        <div className="hero-canvas flex aspect-video w-full items-center justify-center border-b border-border-default" aria-hidden="true">
          <GraduationCap className="size-10 text-accent-text/70" />
        </div>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{p.kinds[program.kind]}</Badge>
          <Badge>{p.formats[program.format]}</Badge>
          <SeatBadge program={program} />
        </div>
        <h2 className="text-lg font-semibold text-text-primary">
          {/* The whole tile is the link's target. */}
          <Link to={`/programs/${encodeURIComponent(program.slug)}`} className="after:absolute after:inset-0">
            {program.title}
          </Link>
        </h2>
        <p className="line-clamp-3 text-sm leading-6 text-text-secondary">{program.summary}</p>
        <ProgramFacts
          program={program}
          muted="text-text-muted"
          className="mt-auto grid grid-cols-2 gap-3 border-t border-border-subtle pt-3 text-xs text-text-primary"
        />
        <p className="text-base font-bold text-accent-text">
          <ProgramPrice price={program.price} />
        </p>
      </div>
    </Card>
  );
}

/** Whether there is still a place, said once. */
export function SeatBadge({ program }: { program: ProgramCard }) {
  const { t, locale } = useLocale();
  const p = t.programs;
  if (program.canRegister) {
    return program.seatsLeft === null ? null : (
      <Badge variant="success">{fill(p.seatsLeft, { count: count(program.seatsLeft, locale) })}</Badge>
    );
  }
  return <Badge variant="warning">{program.seatsLeft === 0 ? p.full : p.statuses.CLOSED}</Badge>;
}
