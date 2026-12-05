import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { usePublicProjects, showcaseImageSrc, type ShowcaseProject } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SpotlightCard } from '@/components/ui/SpotlightCard';

/**
 * Selected work: featured showcase projects from the API — the page's one
 * pinned chapter (M2).
 *
 * On desktop with motion welcome, the section pins and the reader's vertical
 * scroll becomes horizontal travel through the cards: each project passes
 * like a chapter, a rail under the track fills with the same scrub, and the
 * pin releases when the last card has crossed. The travel follows reading
 * direction — in RTL the row overflows to the left, so the track moves +x;
 * in LTR, −x.
 *
 * Everything else — mobile, reduced motion, no-JS, the prerendered HTML, a
 * jsdom test — gets the plain grid the markup already is: the unpinned
 * layout IS the fallback, so nothing is ever hidden waiting for animation.
 * gsap arrives by dynamic import, as in ProcessTimeline, so the eager home
 * chunk never carries the motion stack.
 *
 * Hidden entirely until data arrives (prerender-safe). Cards carry a cover
 * image when the project has one, and a gradient hairline edge in every case.
 */
export function SelectedWork() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const projects = usePublicProjects('all');
  const sectionRef = useRef<HTMLElement>(null);

  const list = projects.data ?? [];
  const featured = [...list]
    .sort((a, b) => Number(b.featured) - Number(a.featured))
    .slice(0, 6);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const stage = section.querySelector<HTMLElement>('[data-work-stage]');
    const viewport = section.querySelector<HTMLElement>('[data-work-viewport]');
    const track = section.querySelector<HTMLElement>('[data-work-track]');
    const fill = section.querySelector<HTMLElement>('.work-rail-fill');
    if (!stage || !viewport || !track) return;

    let cancelled = false;
    let revert: (() => void) | null = null;

    void import('@/lib/motion/gsap').then(({ gsap }) => {
      if (cancelled) return;

      const mm = gsap.matchMedia();
      revert = () => mm.revert();
      // One pin, and only where the stage fits whole: desktop width, enough
      // height for header + cards + rail, and motion not refused. The
      // matchMedia revert removes the tween, the pin-spacer and the class,
      // returning the section to the grid it was.
      mm.add(
        '(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)',
        () => {
          section.classList.add('work-horizontal');
          // Reading direction decides the sign of the travel: in RTL the
          // flex row overflows to the left, so revealing later cards means
          // translating the track rightward (+x); LTR is the mirror.
          const rtl = getComputedStyle(track).direction === 'rtl';
          const travel = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
          if (travel() === 0) {
            // Too few cards to travel: the grid is the better layout.
            section.classList.remove('work-horizontal');
            return;
          }

          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: stage,
              // Pin once the stage clears the floating navbar capsule.
              start: 'top 88px',
              // The pin lasts exactly one track-length of reading.
              end: () => `+=${travel()}`,
              // scrub 1: the track trails the scrollbar by a beat — attached,
              // not glued (the sanctioned 0.5–1.5 band).
              scrub: 1,
              pin: true,
              anticipatePin: 1,
              // Functional values re-measure on refresh (fonts, resize).
              invalidateOnRefresh: true,
            },
          });
          timeline.fromTo(
            track,
            { x: 0 },
            { x: () => (rtl ? 1 : -1) * travel(), ease: 'none' },
            0
          );
          if (fill) {
            timeline.fromTo(fill, { scaleX: 0 }, { scaleX: 1, ease: 'none' }, 0);
          }

          return () => section.classList.remove('work-horizontal');
        }
      );
    });

    return () => {
      cancelled = true;
      revert?.();
    };
    // Re-arm when the number of cards changes (first data arrival included).
  }, [featured.length]);

  if (featured.length === 0) return null;

  return (
    <section ref={sectionRef} id="work" className="scroll-mt-24 py-16 lg:py-24">
      <div data-work-stage>
        <AnimatedSection className="mb-10">
          <p className="eyebrow">{t.home.workEyebrow}</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold text-text-primary sm:text-4xl">
            {t.home.workTitle}
          </h2>
          <p className="mt-3 max-w-2xl text-text-secondary">{t.home.workSubtitle}</p>
        </AnimatedSection>

        <div data-work-viewport className="work-viewport">
          <div
            data-work-track
            className="work-track grid grid-cols-1 gap-6 md:grid-cols-3"
          >
            {featured.map((project, i) => (
              <AnimatedSection key={project.id} delay={i * 0.08} className="h-full">
                <WorkCard project={project} />
              </AnimatedSection>
            ))}
          </div>
        </div>

        {/* The scrub's progress, in reading direction; only rendered visible
            while the pin is armed (index.css). */}
        <div className="work-rail" aria-hidden="true">
          <div className="work-rail-fill" />
        </div>

        <AnimatedSection className="mt-8 text-center">
          <Link
            to="/portfolio"
            className="glass-pill !min-h-11 px-6 text-sm"
          >
            {t.home.workCta}
            <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </AnimatedSection>
      </div>
    </section>
  );
}

function WorkCard({ project }: { project: ShowcaseProject }) {
  const cover = showcaseImageSrc(project.coverUrl);
  return (
    <SpotlightCard as="article" className="group flex h-full flex-col overflow-hidden rounded-[2rem] border border-border-default bg-surface-50 shadow-soft transition-transform duration-(--dur-feedback) hover:-translate-y-1 motion-reduce:transform-none dark:bg-surface-100">
      {cover ? (
        <img
          src={cover}
          alt=""
          loading="lazy"
          className="h-48 w-full object-cover transition-transform duration-(--dur-reveal) motion-reduce:transition-none group-hover:scale-[1.03]"
        />
      ) : (
        <div className="bagh-ground flex h-48 items-center justify-center">
          <span className="font-display text-6xl font-bold text-brand-green-600/80 dark:text-brand-green-300/80">
            {project.title.trim().charAt(0)}
          </span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-7">
        {project.category && (
          <span className="bagh-chip w-fit text-xs">{project.category}</span>
        )}
        <h3 className="mt-3 text-lg font-bold text-text-primary">{project.title}</h3>
        <p className="mt-2 line-clamp-2 flex-1 text-sm leading-6 text-text-secondary">
          {project.summary}
        </p>
        {project.technologies.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {project.technologies.slice(0, 3).map((tech) => (
              <li
                key={tech}
                className="rounded-full border border-border-subtle px-2.5 py-0.5 text-xs text-text-muted"
              >
                {tech}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SpotlightCard>
  );
}
