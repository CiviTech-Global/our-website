import { useEffect, useState } from 'react';
import { usePublicProjects } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

/**
 * The sticky side menu: a slim vertical pill on the start edge that names the
 * page's sections and follows the reader down. Each dot jumps to its section;
 * the active one is the section crossing the reading line. Only sections that
 * are actually on the page get a dot, so a missing one (the work showcase
 * renders nothing until projects load) never leaves a dead link.
 *
 * It stays out of the way over the night hero (the hero has its own way
 * down) and slides in once the first light section arrives. The current
 * section's dot stretches into a short accent bar; hovering or focusing a
 * dot shows its name on a small floating label.
 *
 * Desktop only. Below the breakpoint the navbar is the way around the page.
 */
export function HomeSectionRail() {
  const { t } = useLocale();
  // The work section renders only once projects exist; the same cached query
  // decides both, so the rail never offers a dot to a section that is absent.
  const projects = usePublicProjects('all');
  const hasWork = (projects.data ?? []).length > 0;
  const sections = [
    { id: 'services', label: t.home.servicesEyebrow },
    ...(hasWork ? [{ id: 'work', label: t.home.workEyebrow }] : []),
    { id: 'process', label: t.home.processEyebrow },
    { id: 'packages', label: t.home.packagesEyebrow },
    { id: 'faq', label: t.home.faqEyebrow },
  ];
  const [active, setActive] = useState('');
  // Away until the hero has mostly scrolled by; a page without the hero
  // never hides it.
  const [away, setAway] = useState(
    () => typeof document === 'undefined' || document.getElementById('top') !== null
  );
  const presentKey = sections.map((s) => s.id).join();

  // Hidden while the hero still fills most of the screen.
  useEffect(() => {
    const hero = document.getElementById('top');
    if (!hero) return;
    const update = () => setAway(hero.getBoundingClientRect().bottom > window.innerHeight * 0.35);
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const elements = presentKey
      .split(',')
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: '-40% 0px -50% 0px' }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [presentKey]);

  return (
    <nav
      aria-label={t.home.sectionNav}
      aria-hidden={away || undefined}
      className={cn('section-rail fixed start-5 top-1/2 z-30 hidden -translate-y-1/2 2xl:block', away && 'is-away')}
    >
      <ul className="flex flex-col items-center gap-1 rounded-full border border-border-default bg-surface-50/85 p-1.5 shadow-soft backdrop-blur-xl">
        {sections.map((section) => {
          const isActive = active === section.id;
          return (
            <li key={section.id} className="relative">
              <a
                href={`#${section.id}`}
                aria-label={section.label}
                aria-current={isActive ? 'true' : undefined}
                tabIndex={away ? -1 : undefined}
                className="flex size-7 items-center justify-center"
              >
                <span className="section-rail__dot" />
              </a>
              <span aria-hidden="true" className="section-rail__label">
                {section.label}
              </span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
