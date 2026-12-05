import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';

const CommandPalette = lazy(() => import('./CommandPalette'));

/**
 * The ⌘K trigger: a light glass pill in the bar, plus the global keyboard
 * shortcut (⌘K on macOS, Ctrl+K elsewhere), that lazy-mounts the palette.
 *
 * The palette's code and strings stay out of the page until first opened —
 * `lazy()`, and it renders nothing while closed — so the trigger costs a
 * button and an event listener.
 */
export function CommandPaletteLauncher({ variant = 'default' }: { variant?: 'default' | 'expanding' }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  // The palette's strings are only read once it is open; `t.nav.quickSearch`
  // is a complete dictionary key, but this guard keeps the trigger safe in
  // any partial test mock of useLocale.
  const label = t.nav.quickSearch ?? 'Search';

  const openPalette = useCallback(() => setOpen(true), []);
  const closePalette = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      {/* The `expanding` variant: the icon alone at rest, the label and the
          shortcut hint gliding out on hover — a width transition, not a
          reveal, so nothing reflows outside the pill. */}
      {variant === 'expanding' ? (
        <button
          type="button"
          onClick={openPalette}
          aria-label={label}
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          title={`${label} (Ctrl K)`}
          className="group inline-flex h-10 shrink-0 items-center gap-2 overflow-hidden rounded-full border border-border-default bg-surface-50/60 px-3 text-sm text-text-muted transition-colors duration-(--dur-feedback) hover:border-border-strong hover:text-text-primary dark:bg-surface-100/60"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="max-w-0 whitespace-nowrap opacity-0 transition-all duration-(--dur-reveal) ease-out group-hover:max-w-40 group-hover:opacity-100 motion-reduce:transition-none">
            {label}
          </span>
          <kbd
            dir="ltr"
            className="max-w-0 overflow-hidden whitespace-nowrap rounded border border-border-default px-1 py-0.5 text-[10px] font-semibold opacity-0 transition-all duration-(--dur-reveal) ease-out group-hover:max-w-16 group-hover:px-1 group-hover:opacity-100 motion-reduce:transition-none"
          >
            Ctrl K
          </kbd>
        </button>
      ) : (
        <button
          type="button"
          onClick={openPalette}
          aria-label={label}
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K"
          title={`${label} (Ctrl K)`}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-border-default bg-surface-50/60 px-3 text-sm text-text-muted transition-colors hover:border-border-strong hover:text-text-primary dark:bg-surface-100/60"
        >
          <Search className="size-4" aria-hidden="true" />
          <span className="hidden xl:inline">{label}</span>
          <kbd className="hidden rounded border border-border-default px-1 py-0.5 text-[10px] font-semibold xl:inline-block">
            {/* "Ctrl K" reads in both directions; keep it LTR-neutral. */}
            <span dir="ltr">Ctrl K</span>
          </kbd>
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <CommandPalette onClose={closePalette} />
        </Suspense>
      )}
    </>
  );
}
