import { Link } from 'react-router';
import { showcaseImageSrc, type ShowcaseProject, type ShowcaseProjectKind } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

export function useKindLabels(): Record<ShowcaseProjectKind, string> {
  const { t } = useLocale();
  return { CLIENT: t.studio.kindClient, PRODUCT: t.studio.kindProduct, SAMPLE: t.studio.kindSample };
}

/** One piece of work: its picture, its name, and what it changed. */
export function WorkCard({ project }: { project: ShowcaseProject }) {
  const kinds = useKindLabels();
  const facts = [project.kind && kinds[project.kind], project.client?.name, project.category].filter(Boolean);

  return (
    <Link to={`/portfolio/${project.id}`} className="group aura-card aura-lift block h-full !rounded-3xl p-3">
      <WorkCover project={project} className="transition-opacity duration-(--dur-feedback) group-hover:opacity-90" />
      <h3 className="mt-4 px-2 text-lg font-bold text-text-primary group-hover:underline">{project.title}</h3>
      <p className="mt-1 line-clamp-2 px-2 text-sm leading-7 text-text-secondary">{project.outcome || project.summary}</p>
      {facts.length > 0 && <p className="mt-1.5 px-2 pb-2 text-sm text-text-muted">{facts.join(' · ')}</p>}
    </Link>
  );
}

/** One of four, the same one every time, so a shelf without pictures is not one grey row. */
const tintOf = (id: string) => [...id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 4;

/** The picture, or the name set large while there is none yet. */
export function WorkCover({ project, className }: { project: ShowcaseProject; className?: string }) {
  const cover = showcaseImageSrc(project.coverUrl) ?? showcaseImageSrc(project.screenshots[0]?.url ?? null);
  const frame = cn('aspect-[16/10] w-full overflow-hidden rounded-3xl border border-border-default', className);
  return cover ? (
    <img src={cover} alt="" loading="lazy" className={cn(frame, 'object-cover object-top')} />
  ) : (
    <div className={cn(frame, 'work-blank', `work-blank--${tintOf(project.id)}`)} aria-hidden="true">
      <span className="text-center text-2xl font-extrabold text-white sm:text-3xl">{project.title}</span>
    </div>
  );
}
