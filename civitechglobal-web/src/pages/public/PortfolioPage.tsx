import { useSearchParams } from 'react-router';
import { usePublicProjects, type ShowcaseProjectKind } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Spinner } from '@/components/ui/Spinner';
import { NeedBand } from '@/components/studio/NeedBand';
import { useKindLabels, WorkCard } from '@/components/studio/WorkCard';
import { cn } from '@/lib/utils';

const KINDS: ShowcaseProjectKind[] = ['CLIENT', 'PRODUCT', 'SAMPLE'];

/**
 * The collection: everything staff published in the panel, in their order.
 *
 * One filter, by what kind of work it is, and only once the collection holds
 * more than one kind. It lives in the address, so a filtered view is a link
 * somebody can send.
 */
export default function PortfolioPage() {
  const { t } = useLocale();
  const s = t.studio;
  useDocumentTitle(s.collectionTitle, { description: t.seo.portfolio });
  const kinds = useKindLabels();
  const { data, isLoading } = usePublicProjects('all');
  const [params, setParams] = useSearchParams();

  const present = KINDS.filter((kind) => data?.some((project) => project.kind === kind));
  const kind = present.find((value) => value === params.get('kind'));
  const shown = (data ?? []).filter((project) => !kind || project.kind === kind);

  return (
    <div className="page-frame">
      <PageHeader size="hero" title={s.collectionTitle} subtitle={s.collectionBody} className="mb-10" />

      {present.length > 1 && (
        <div role="group" aria-label={t.common.filter} className="mb-10 flex flex-wrap gap-2">
          {[undefined, ...present].map((value) => (
            <button
              key={value ?? 'all'}
              type="button"
              aria-pressed={kind === value}
              onClick={() => setParams(value ? { kind: value } : {}, { replace: true, preventScrollReset: true })}
              className={cn(
                'min-h-11 rounded-full border px-5 text-sm font-semibold transition-colors',
                kind === value
                  ? 'border-accent-text bg-accent-soft text-accent-text'
                  : 'border-border-default text-text-secondary hover:border-accent-text hover:text-text-primary',
              )}
            >
              {value ? kinds[value] : s.kindAll}
            </button>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}
      {data && shown.length === 0 && <EmptyState title={t.showcase.projectsEmpty} />}

      <ul className="grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((project, index) => (
          <li key={project.id}>
            <AnimatedSection delay={Math.min(index, 5) * 0.04} className="h-full">
              <WorkCard project={project} />
            </AnimatedSection>
          </li>
        ))}
      </ul>

      <div className="mt-12">
        <NeedBand />
      </div>
    </div>
  );
}
