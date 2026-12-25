import { Link, useParams } from 'react-router';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { usePublicProjects } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { ProjectGallery } from '@/components/showcase/ProjectGallery';
import { NeedBand } from '@/components/studio/NeedBand';
import { useKindLabels, WorkCard, WorkCover } from '@/components/studio/WorkCard';

/**
 * One piece from the collection: the result first, then the trouble it ended
 * and what was built. Each part appears only when staff have written it.
 */
export default function WorkPage() {
  const { t } = useLocale();
  const s = t.studio;
  const { id } = useParams();
  const kinds = useKindLabels();
  // The collection is one short, cached list, so its pages read from it.
  const { data, isLoading } = usePublicProjects('all');
  const project = data?.find((item) => item.id === id);
  useDocumentTitle(project?.title ?? s.collectionTitle, { description: project?.outcome ?? project?.summary });

  if (isLoading) {
    return (
      <div className="page-frame flex justify-center py-24">
        <Spinner label={t.common.loading} />
      </div>
    );
  }
  if (!project) {
    return (
      <div className="page-frame">
        <EmptyState
          title={s.workMissing}
          action={
            <Link to="/portfolio" className="primary-pill">
              {s.workCta}
            </Link>
          }
        />
      </div>
    );
  }

  const facts = [project.kind && kinds[project.kind], project.client?.name, project.category].filter(Boolean);
  const story = [
    { title: s.challenge, body: project.challenge },
    { title: s.built, body: project.description },
    { title: s.outcome, body: project.outcome && project.outcome !== project.summary ? project.outcome : null },
  ].filter((part) => part.body);
  const like = `/start-project?${new URLSearchParams({ need: s.startLike.replace('{title}', project.title) })}`;
  const others = (data ?? []).filter((item) => item.id !== project.id).slice(0, 3);

  return (
    <article className="page-frame">
      <header className="mb-10 max-w-3xl">
        {facts.length > 0 && <p className="text-sm font-semibold text-accent-text">{facts.join(' · ')}</p>}
        <h1 className="mt-2 text-3xl font-extrabold text-text-primary sm:text-5xl sm:leading-tight">{project.title}</h1>
        <p className="mt-4 whitespace-pre-line text-lg leading-loose text-text-secondary">{project.summary}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link to={like} className="primary-pill">
            {s.wantLike}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
          {project.projectUrl && (
            <a href={project.projectUrl} target="_blank" rel="noopener noreferrer" className="glass-pill">
              {s.seeLive}
              <ExternalLink className="size-4" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      <WorkCover project={project} />

      {story.length > 0 && (
        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-12">
          {story.map((part) => (
            <section key={part.title}>
              <h2 className="text-xl font-extrabold text-accent-text">{part.title}</h2>
              <p className="mt-3 whitespace-pre-line leading-loose text-text-secondary">{part.body}</p>
            </section>
          ))}
        </div>
      )}

      {project.screenshots.length > 0 && (
        <div className="mt-14">
          <ProjectGallery shots={project.screenshots} title={project.title} />
        </div>
      )}

      {project.technologies.length > 0 && (
        <p className="mt-10 text-sm text-text-secondary">
          {t.showcase.builtWith}: <bdi dir="ltr">{project.technologies.join(', ')}</bdi>
        </p>
      )}

      {others.length > 0 && (
        <section className="mt-20">
          <h2 className="mb-8 text-2xl font-extrabold text-text-primary">{s.moreWork}</h2>
          <ul className="grid gap-8 md:grid-cols-3">
            {others.map((item) => (
              <li key={item.id}>
                <WorkCard project={item} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-12">
        <NeedBand />
      </div>
    </article>
  );
}
