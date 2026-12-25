import type { ReactNode } from 'react';
import { Floaters } from '@/components/studio/Live';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  /** The small pill label above the headline (a section or page name). */
  eyebrow?: ReactNode;
  title: ReactNode;
  /** An optional second headline line, set in grey (the samples' two-tone head). */
  titleSoft?: ReactNode;
  subtitle?: ReactNode;
  /** Buttons or links under the lede. */
  actions?: ReactNode;
  /** `hero` is the large, centred head of a marketing page; `list` the compact head of a directory. */
  size?: 'hero' | 'list';
  align?: 'start' | 'center';
  className?: string;
  children?: ReactNode;
}

/**
 * The head every public page opens with, so pages read as one site: the
 * same label, headline, lede and action rhythm everywhere. Styles live in
 * index.css (`.page-header`, `.page-title`, `.page-lede`).
 */
export function PageHeader({
  eyebrow,
  title,
  titleSoft,
  subtitle,
  actions,
  size = 'list',
  align = size === 'hero' ? 'center' : 'start',
  className,
  children,
}: PageHeaderProps) {
  return (
    <header className={cn('page-header', align === 'center' && 'page-header--center', size === 'hero' && 'page-header--live', className)}>
      {size === 'hero' && align === 'center' && (
        <Floaters places={[[4, 12, -13], [13, 62, 9], [96, 8, 12], [87, 58, -10]]} className="max-xl:hidden" />
      )}
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className={cn('page-title', size === 'hero' && 'page-title--hero')}>
        {title}
        {titleSoft && <span className="page-title__soft">{titleSoft}</span>}
      </h1>
      {subtitle && <p className="page-lede">{subtitle}</p>}
      {children}
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
