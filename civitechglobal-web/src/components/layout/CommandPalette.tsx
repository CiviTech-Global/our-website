import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { Search, CornerDownLeft } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useTheme } from '@/contexts/ThemeProvider';
import { features } from '@/lib/features';

/**
 * The ⌘K / Ctrl+K command palette: every section of the site one keystroke
 * away, plus the two app-wide switches (theme; animations pause rides the
 * footer control, not repeated here).
 *
 * Design choices, following the frequency law — this is the site's most
 * frequent repeat action, opened dozens of times a day:
 *  - **Instant.** No open/close animation. A command palette must feel like
 *    a keyboard, and a keyboard has no transitions. The first keystroke
 *    lands in the input.
 *  - **One field, full keyboard.** type to filter (Persian-aware,
 *    case-insensitive), ↑/↓ to move, Enter to open, Escape to close,
 *    Home/End to the ends. `role="combobox"` + `role="listbox"` +
 *    `aria-activedescendant`, and the result count is a polite atomic
 *    status region.
 *  - **Focus is borrowed, then returned.** The element that was focused
 *    when the palette opened is focused again on close; the page behind is
 *    scroll-locked while it is open.
 *
 * Loaded lazily by CommandPaletteLauncher and only rendered while open, so
 * neither its code nor its strings are on the landing page's critical path.
 */

interface CommandItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  run: () => void;
}

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t, locale } = useLocale();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const c = t.command;

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<Element | null>(null);

  const go = useCallback(
    (to: string) => () => {
      onClose();
      navigate(to);
    },
    [onClose, navigate]
  );

  const nav = t.nav;
  const items: CommandItem[] = useMemo(() => {
    const groupNav = c.groupNav;
    const go1 = (id: string, label: string, to: string, hint?: string): CommandItem => ({
      id,
      label,
      group: groupNav,
      hint,
      run: () => {
        onClose();
        navigate(to);
      },
    });

    const list: CommandItem[] = [
      go1('services', nav.services, '/services'),
      go1('start-project', nav.startProject, '/start-project'),
      go1('portfolio', nav.portfolio, '/portfolio'),
      go1('pricing', nav.pricing, '/pricing'),
      go1('about', nav.about, '/about'),
      go1('contact', nav.contact, '/contact'),
      go1('team', nav.team, '/team'),
      go1('track', nav.track, '/track'),
      go1('blog', nav.blog, '/blog'),
      go1('help', t.help.centreTitle, '/help'),
      go1('join', nav.joinUs, '/join'),
      go1('volunteer', nav.volunteer, '/volunteer'),
    ];

    // The verticals of the platform — secondary on the landing page, first
    // here: this is where somebody in a hurry looks.
    const groupPlatform = c.groupPlatform;
    const platform: CommandItem[] = [
      { id: 'insurance', label: nav.insurance, group: groupPlatform, run: go('/insurance') },
      { id: 'jobs', label: nav.jobs, group: groupPlatform, run: go('/jobs') },
      { id: 'projects', label: nav.freelance, group: groupPlatform, run: go('/projects') },
      { id: 'books', label: nav.books, group: groupPlatform, run: go('/books') },
      { id: 'consult', label: nav.consult, group: groupPlatform, run: go('/consult') },
      { id: 'experts', label: nav.experts, group: groupPlatform, run: go('/experts') },
    ];
    if (features.tradeMaster) {
      platform.unshift({ id: 'marketplace', label: nav.localMarket, group: groupPlatform, run: go('/marketplace') });
    }

    const actions: CommandItem[] = [
      {
        id: 'theme',
        label: theme === 'dark' ? t.theme.light : t.theme.dark,
        group: c.groupActions,
        hint: c.hintTheme,
        run: () => {
          toggleTheme();
        },
      },
    ];

    return [...list, ...platform, ...actions];
  }, [c, nav, t.help.centreTitle, t.theme, theme, navigate, onClose, toggleTheme, go]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(locale === 'fa' ? 'fa-IR' : locale);
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLocaleLowerCase(locale === 'fa' ? 'fa-IR' : locale).includes(q) ||
        item.hint?.toLocaleLowerCase(locale === 'fa' ? 'fa-IR' : locale).includes(q)
    );
  }, [items, query, locale]);

  // Keep the active row inside the filtered list as it shrinks. Adjusted
  // during render (React's documented pattern), not in an effect: a reset
  // in an effect would paint one frame with a stale active row first.
  const [previousQuery, setPreviousQuery] = useState(query);
  if (previousQuery !== query) {
    setPreviousQuery(query);
    setActiveIndex(0);
  }

  // Focus the input; remember what to return focus to; lock the page.
  useEffect(() => {
    previouslyFocused.current = document.activeElement;
    inputRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      (previouslyFocused.current as HTMLElement | null)?.focus?.();
    };
  }, []);

  // Keep the active row scrolled into view.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    list
      .querySelector<HTMLElement>('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  // Keyboard, on the document (jsx-a11y forbids listeners on a non-interactive
  // role="dialog"; the repo's navbar uses the same pattern): the command
  // keys, and a focus trap keeping Tab inside the dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The command keys. IME composition guard: never act on a key that
      // is finishing a composition.
      if (!event.isComposing) {
        switch (event.key) {
          case 'Escape':
            event.preventDefault();
            onClose();
            return;
          case 'ArrowDown':
            event.preventDefault();
            setActiveIndex((i) => (filtered.length === 0 ? 0 : (i + 1) % filtered.length));
            return;
          case 'ArrowUp':
            event.preventDefault();
            setActiveIndex((i) => (filtered.length === 0 ? 0 : (i - 1 + filtered.length) % filtered.length));
            return;
          case 'Home':
            // Home/End move in the list only when not editing text at the
            // caret ends... convention here: they always move the list.
            event.preventDefault();
            setActiveIndex(0);
            return;
          case 'End':
            event.preventDefault();
            setActiveIndex(Math.max(0, filtered.length - 1));
            return;
          case 'Enter': {
            event.preventDefault();
            const item = filtered[activeIndex];
            if (!item) return;
            // An action that doesn't navigate keeps the palette open (theme
            // toggling reads as one continuous choice); navigation closes.
            item.run();
            if (item.id !== 'theme') onClose();
            return;
          }
        }
      }

      // The focus trap.
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(
          'input, button:not([disabled]):not([tabindex="-1"]), a[href]:not([tabindex="-1"])'
        )
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [filtered, activeIndex, onClose]);

  const groups = useMemo(() => {
    const order = [c.groupNav, c.groupPlatform, c.groupActions];
    return order
      .map((name) => ({ name, items: filtered.filter((item) => item.group === name) }))
      .filter((group) => group.items.length > 0);
  }, [filtered, c]);

  // Focus trap: keep Tab inside the dialog.

  // aria-activedescendant points at option ids; build a flat index map so
  // grouped rendering stays keyboard-correct.
  const flatIndex = useMemo(() => {
    const map = new Map<string, number>();
    filtered.forEach((item, i) => map.set(item.id, i));
    return map;
  }, [filtered]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[14vh]">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[oklch(18%_0.035_264/0.45)]"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={c.title}
        className="liquid-glass relative w-full max-w-xl rounded-2xl border border-border-default bg-surface-50 shadow-soft-lg"
      >
        {/* The field. */}
        <div className="flex items-center gap-3 border-b border-border-subtle px-4">
          <Search className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={true}
            aria-controls="command-list"
            aria-activedescendant={
              filtered.length > 0 ? `command-option-${filtered[activeIndex]?.id}` : undefined
            }
            aria-label={c.title}
            placeholder={c.placeholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-12 flex-1 bg-transparent text-base text-text-primary outline-none placeholder:text-text-muted"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="hidden rounded-md border border-border-default px-1.5 py-0.5 text-[10px] font-semibold text-text-muted sm:block">
            Esc
          </kbd>
        </div>

        {/* Results. */}
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-text-muted">{c.noResults}</p>
          ) : (
            <ul ref={listRef} id="command-list" role="listbox" aria-label={c.title}>
              {groups.map((group) => (
                <li key={group.name} role="presentation">
                  <p className="app-label px-3 pb-1 pt-3">{group.name}</p>
                  <ul role="group" aria-label={group.name} className="flex flex-col gap-0.5">
                    {group.items.map((item) => {
                      const index = flatIndex.get(item.id) ?? 0;
                      const selected = index === activeIndex;
                      return (
                        <li key={item.id} role="presentation">
                          <button
                            id={`command-option-${item.id}`}
                            type="button"
                            role="option"
                            tabIndex={-1}
                            aria-selected={selected}
                            onClick={() => {
                              item.run();
                              if (item.id !== 'theme') onClose();
                            }}
                            onPointerMove={() => setActiveIndex(index)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm ${
                              selected
                                ? 'bg-brand-green-500/10 text-brand-green-700 dark:text-brand-green-300'
                                : 'text-text-secondary hover:bg-surface-200/70 hover:text-text-primary'
                            }`}
                          >
                            <span className="font-medium">{item.label}</span>
                            {item.hint && <span className="text-xs text-text-muted">{item.hint}</span>}
                            {selected && (
                              <CornerDownLeft className="size-3.5 shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* The keyboard legend. */}
        <div className="flex items-center justify-between gap-3 border-t border-border-subtle px-4 py-2.5 text-[11px] text-text-muted">
          <span>{c.hintNavigate}</span>
          <span className="hidden sm:inline">{c.hintOpen}</span>
          <span className="hidden sm:inline">{c.hintClose}</span>
        </div>

        {/* The count, atomically announced. */}
        <p role="status" className="sr-only">
          {c.results.replace('{count}', String(filtered.length))}
        </p>
      </div>
    </div>,
    document.body
  );
}

