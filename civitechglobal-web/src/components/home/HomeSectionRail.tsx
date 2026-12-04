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
  const presentKey = sections.map((s) => s.id).join();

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
      className="fixed start-4 top-1/2 z-30 hidden -translate-y-1/2 2xl:block"
    >
      <ul className="flex flex-col items-center gap-3 rounded-full border border-border-default bg-surface-50/80 px-2 py-4 shadow-soft backdrop-blur-xl dark:bg-surface-100/70">
        {sections.map((section) => {
          const isActive = active === section.id;
          return (
            <li key={section.id} className="group relative">
              <a
                href={`#${section.id}`}
                aria-label={section.label}
                aria-current={isActive ? 'true' : undefined}
                className="flex size-5 items-center justify-center"
              >
                <span
                  className={cn(
                    'block size-2.5 rounded-full transition-all duration-(--dur-feedback)',
                    isActive
                      ? 'scale-125 bg-brand-green-500 dark:bg-brand-green-300'
                      : 'bg-surface-400 group-hover:bg-brand-green-400'
                  )}
                />
              </a>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute start-full top-1/2 ms-3 -translate-y-1/2 whitespace-nowrap rounded-full bg-surface-950 px-3 py-1 text-xs font-semibold text-surface-50 opacity-0 transition-opacity duration-(--dur-feedback) group-hover:opacity-100 dark:bg-surface-50 dark:text-surface-950"
              >
                {section.label}
              </span>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
