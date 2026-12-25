import type { ReactNode } from 'react';
import { AnimatedSection } from './AnimatedSection';
import { Floaters } from '@/components/studio/Live';
import { cn } from '@/lib/utils';

/**
 * The unified page head for public pages: eyebrow + title + subtitle +
 * actions on a quiet Noor-stage ground, in the same frame as the rest of
 * the page. The 2.0 redesign brings every core page back to the one stage
 * the home hero established, instead of each page inventing its header.
 *
 * `bagh-noor-stage` without the 3D scene: the scene stays unique to the
 * landing page; every other page gets the atmosphere, which is the part
 * that does the branding work, at zero GPU cost.
 */
export function PageHeroStage({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  align = 'start',
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  /** Extra content under the subtitle (forms, stats, trust chips). */
  children?: ReactNode;
  align?: 'start' | 'center';
  className?: string;
}) {
  const centered = align === 'center';
  return (
    <section
      className={cn(
        'bagh-noor-stage bagh-ground relative isolate mb-12 overflow-hidden rounded-[var(--radius-feature)] border border-border-subtle px-6 py-12 sm:px-10 sm:py-16',
        className
      )}
    >
      {centered && (
        <Floaters places={[[9, 26, -13], [17, 72, 9], [91, 22, 12], [83, 70, -10]]} className="max-xl:hidden" />
      )}
      <AnimatedSection className={cn('relative', centered && 'mx-auto max-w-3xl text-center')}>
        {eyebrow && <p className={cn('eyebrow', centered && 'justify-center')}>{eyebrow}</p>}
        <h1 className="mt-4 text-3xl font-extrabold leading-tight text-text-primary sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        {subtitle && (
          <p className={cn('mt-4 max-w-2xl text-lg leading-loose text-text-secondary', centered && 'mx-auto')}>
            {subtitle}
          </p>
        )}
        {actions && (
          <div className={cn('mt-8 flex flex-wrap items-center gap-3', centered && 'justify-center')}>
            {actions}
          </div>
        )}
        {children}
      </AnimatedSection>
    </section>
  );
}
