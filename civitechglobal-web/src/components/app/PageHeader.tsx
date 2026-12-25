import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { usePageCrumb } from './shell-context';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  /** Right-aligned (left in RTL). One primary action at most. */
  actions?: ReactNode;
  /** A small element beside the title — a status chip on a detail page. */
  titleAdornment?: ReactNode;
  /** Summary figures under the title, usually a row of StatCards. */
  summary?: ReactNode;
  /** The two overviews only: the welcome on a lit panel, its figures riding over the edge. */
  greeting?: boolean;
  className?: string;
}

/**
 * The top of every dashboard screen: the public site's section head at
 * working size — a bold title and a line saying what the screen is for — then
 * the actions that act on
 * the whole screen and, optionally, the figures that summarise it.
 *
 * The same structure on every screen is the point. A reader who has learned
 * where one screen keeps its "add" button has learned all of them.
 *
 * The title also becomes the last breadcrumb when the screen is below a
 * navigation link — a detail page — so the trail names the record being read.
 */
export function PageHeader({ title, description, actions, titleAdornment, summary, greeting, className }: PageHeaderProps) {
  usePageCrumb(title);

  return (
    <header className={cn('mb-6 flex flex-col gap-4', className)}>
      <div
        className={cn(
          'flex flex-wrap items-start justify-between gap-x-6 gap-y-3',
          greeting && 'lit-panel rounded-3xl px-5 pt-6 sm:px-7 sm:pt-8',
          greeting && (summary ? 'pb-20' : 'pb-6 sm:pb-8')
        )}
      >
        <div className="min-w-0 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className={cn('text-page font-extrabold', greeting ? 'text-white' : 'text-app-text')}>{title}</h1>
            {titleAdornment}
          </div>
          {description && <p className={cn('mt-1.5 text-body', greeting ? 'text-white' : 'text-app-text-3')}>{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {greeting && summary ? <div className="-mt-[4.5rem] px-3 sm:px-5">{summary}</div> : summary}
    </header>
  );
}
