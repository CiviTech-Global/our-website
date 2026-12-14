import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { AnimatedSection } from './AnimatedSection';

export interface SectionHeadProps {
  /** The pill label above the heading. */
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Centred by default, like the design samples; `start` for a head in a side column. */
  align?: 'center' | 'start';
  className?: string;
  /** Extra content under the lede (a link, a note). */
  children?: ReactNode;
}

/**
 * The head of a section on a public page: pill label, heading, lede. Every
 * section of the home page (and any marketing page) opens with it, so the
 * rhythm and type are one across the site. Styles: `.section-head`,
 * `.section-title` and `.page-lede` in index.css.
 */
export function SectionHead({ eyebrow, title, subtitle, align = 'center', className, children }: SectionHeadProps) {
  return (
    <AnimatedSection className={cn('section-head', align === 'start' && 'section-head--start', className)}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="section-title">{title}</h2>
      {subtitle && <p className="page-lede">{subtitle}</p>}
      {children}
    </AnimatedSection>
  );
}
