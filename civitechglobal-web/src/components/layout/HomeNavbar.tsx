import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import { ArrowUpRight, LayoutDashboard, List, LogOut, Moon, ShieldCheck, Sun, UserRound, X } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useTheme } from '@/contexts/ThemeProvider';
import { useAuth } from '@/contexts/AuthProvider';
import { LocalePicker } from '@/components/layout/LocalePicker';
import { CommandPaletteLauncher } from './CommandPaletteLauncher';
import { BrandMark } from '@/components/ui/BrandMark';
import { MAIN_LINKS, ECOSYSTEM_LINKS, type NavLinkItem } from './FuturisticNavbar';
import { cn } from '@/lib/utils';

const LINKS = [
  { to: '/services', key: 'services' },
  { to: '/portfolio', key: 'portfolio' },
  { to: '/pricing', key: 'pricing' },
  { to: '/about', key: 'about' },
  { to: '/blog', key: 'blog' },
] as const;

/** display:none chrome (sheet-only or panel-only controls) cannot take focus. */
function isVisible(el: HTMLElement) {
  return el.offsetParent !== null || getComputedStyle(el).display !== 'none';
}

/**
 * The home navbar: one long glass capsule across the top. The brand mark
 * sits on the start edge, the site's main pages run through the middle, and
 * the end edge carries the controls: search, guide, language, theme,
 * account, the start action, and the list icon.
 *
 * The list icon opens the site menu with exactly the behaviour the shared
 * navbar gives it: a dropdown panel anchored under the capsule on desktop,
 * a full-screen sheet on small screens — focus moves in and returns to the
 * trigger, Tab is trapped inside, Escape and an outside press dismiss it,
 * and the page behind the sheet does not scroll. The menu's groups are the
 * shared navbar's own lists, so both bars always offer the same site.
 */
export function HomeNavbar({ overlay = false }: { overlay?: boolean }) {
  const { t } = useLocale();
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const homeUrl = isAdmin ? '/admin' : '/dashboard';
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  // A press outside the panel (and outside its trigger) dismisses it. On
  // small screens the sheet covers the viewport, so every press lands
  // inside it and this never fires there.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (overlayRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  // Focus moves into the menu on open and returns to the trigger on close.
  // The page behind may only scroll freely on desktop, where the menu is a
  // panel — the mobile sheet replaces the page, so it must not scroll.
  useEffect(() => {
    if (!open) return;
    const isDesktop = window.matchMedia('(min-width: 1280px)').matches;
    const previousOverflow = document.body.style.overflow;
    if (!isDesktop) document.body.style.overflow = 'hidden';
    const trigger = triggerRef.current;
    const root = overlayRef.current;
    const first = root
      ? Array.from(root.querySelectorAll<HTMLElement>('a, button')).find(isVisible)
      : undefined;
    first?.focus();
    return () => {
      if (!isDesktop) document.body.style.overflow = previousOverflow;
      trigger?.focus();
    };
  }, [open]);

  // A minimal focus trap, bound on the document while the menu is open: Tab
  // and Shift+Tab cycle between the menu's own controls, so focus can never
  // fall through to the page behind.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const root = overlayRef.current;
      if (!root) return;
      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      ).filter(isVisible);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !root.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header
      className={cn(
        'z-40 px-4 sm:px-6 lg:px-8',
        // On the home route the navbar floats over the hero, which runs to
        // the top of the viewport behind it; elsewhere it holds its own row.
        overlay ? 'fixed inset-x-0 top-0 pt-3 sm:pt-4' : 'sticky top-3 sm:top-4'
      )}
    >
      <nav
        aria-label={t.common.brand}
        className="liquid-glass mx-auto flex max-w-[76rem] items-center justify-between gap-3 rounded-full py-2 ps-4 pe-2 shadow-soft"
      >
        <Link to="/" aria-label={t.common.brand} className="flex shrink-0 items-center gap-2.5 font-semibold text-text-primary">
          <BrandMark className="size-9 object-contain" />
        </Link>

        <ul className="hidden items-center gap-1 xl:flex">
          {LINKS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors duration-(--dur-feedback)',
                    isActive
                      ? 'bg-brand-green-500/10 text-brand-green-700 dark:text-brand-green-300'
                      : 'text-text-secondary hover:bg-surface-200/70 hover:text-text-primary'
                  )
                }
              >
                {t.nav[item.key]}
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-1">
          {/* Search: the icon alone at rest, label and shortcut gliding out
              on hover. */}
          <CommandPaletteLauncher variant="expanding" />
          <LocalePicker />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t.theme.light : t.theme.dark}
            title={theme === 'dark' ? t.theme.light : t.theme.dark}
            className="hidden rounded-full p-2 text-text-secondary transition-colors hover:bg-surface-200/70 hover:text-text-primary md:inline-flex"
          >
            {theme === 'dark' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
          </button>

          {/* Account, as icons only: the dashboard (or admin) door and the
              way out when signed in, the sign-in door when not. */}
          {isAuthenticated ? (
            <>
              <Link
                to={homeUrl}
                aria-label={isAdmin ? t.nav.admin : t.nav.dashboard}
                title={isAdmin ? t.nav.admin : t.nav.dashboard}
                className="inline-flex size-10 items-center justify-center rounded-full text-text-secondary transition-colors duration-(--dur-feedback) hover:bg-surface-200/70 hover:text-text-primary"
              >
                {isAdmin ? <ShieldCheck className="size-4" aria-hidden="true" /> : <LayoutDashboard className="size-4" aria-hidden="true" />}
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                aria-label={t.nav.logout}
                title={t.nav.logout}
                className="inline-flex size-10 items-center justify-center rounded-full text-text-secondary transition-colors duration-(--dur-feedback) hover:bg-surface-200/70 hover:text-text-primary"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <Link
              to="/login"
              aria-label={t.nav.login}
              title={t.nav.login}
              className="inline-flex size-10 items-center justify-center rounded-full text-text-secondary transition-colors duration-(--dur-feedback) hover:bg-surface-200/70 hover:text-text-primary"
            >
              <UserRound className="size-4" aria-hidden="true" />
            </Link>
          )}

          <Link
            to="/start-project"
            className="primary-pill ms-1 hidden !h-10 !min-h-10 shrink-0 whitespace-nowrap px-5 text-sm md:inline-flex"
          >
            {t.nav.startProject}
          </Link>

          {/* Every page of the site, as a list icon that opens the same
              dropdown the shared navbar's menu opens. */}
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-haspopup="dialog"
            aria-label={open ? t.common.close : t.nav.all}
            title={open ? t.common.close : t.nav.all}
            className="ms-1 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-text-secondary transition-colors duration-(--dur-feedback) hover:bg-surface-200/70 hover:text-text-primary"
          >
            {open ? <X className="size-4" aria-hidden="true" /> : <List className="size-4" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open && (
        <div
          ref={overlayRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${panelId}-title`}
          className={cn(
            'ct-fade-in z-50 text-text-primary',
            // Small screens: a full-screen sheet that replaces the page.
            'max-xl:fixed max-xl:inset-0 max-xl:overflow-y-auto max-xl:overscroll-contain max-xl:bg-surface-50/95 max-xl:backdrop-blur-xl max-xl:dark:bg-surface-950/95',
            // Desktop: a dropdown panel anchored under the capsule, at the
            // end edge where the trigger sits.
            'xl:absolute xl:inset-x-0 xl:top-full xl:px-8 xl:pt-3'
          )}
        >
          <div className="mx-auto w-full max-w-[76rem]">
            <div className="px-5 pb-10 pt-5 sm:px-8 xl:ms-auto xl:max-h-[70dvh] xl:w-full xl:max-w-[40rem] xl:overflow-y-auto xl:rounded-2xl xl:border xl:border-border-subtle xl:bg-surface-50 xl:p-5 xl:shadow-soft-lg xl:dark:bg-surface-900">
              {/* Sheet-only chrome: the panel on desktop is dismissed by the
                  trigger, Escape, or a press outside it. */}
              <div className="flex items-center justify-between xl:hidden">
                <Link to="/" onClick={close} aria-label={t.common.brand} className="flex items-center gap-2 font-semibold">
                  <BrandMark className="size-9 object-contain" />
                </Link>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t.common.close}
                  className="glass-pill !min-h-10 !px-4 text-sm"
                >
                  <X className="size-4" aria-hidden="true" />
                  {t.common.close}
                </button>
              </div>

              <div className="mt-8 grid gap-8 xl:mt-0 xl:grid-cols-2 xl:gap-6">
                <MenuGroup
                  title={t.nav.groupMain}
                  links={MAIN_LINKS}
                  onNavigate={close}
                  titleId={`${panelId}-title`}
                />
                <MenuGroup
                  title={t.nav.groupEcosystem}
                  links={ECOSYSTEM_LINKS}
                  onNavigate={close}
                />
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-5">
                <LocalePicker variant="inline" />
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="glass-pill md:hidden"
                >
                  {theme === 'dark' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
                  {theme === 'dark' ? t.theme.light : t.theme.dark}
                </button>
                {isAuthenticated ? (
                  <>
                    <Link to={homeUrl} onClick={close} className="glass-pill">
                      {isAdmin ? t.nav.admin : t.nav.dashboard}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        logout();
                      }}
                      className="glass-pill"
                    >
                      <LogOut className="size-4" aria-hidden="true" />
                      {t.nav.logout}
                    </button>
                  </>
                ) : (
                  <Link to="/login" onClick={close} className="glass-pill">
                    {t.nav.login}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function MenuGroup({
  title,
  links,
  onNavigate,
  titleId,
}: {
  title: string;
  links: readonly NavLinkItem[];
  onNavigate: () => void;
  titleId?: string;
}) {
  const { t } = useLocale();
  return (
    <section>
      <p id={titleId} className="eyebrow">
        {title}
      </p>
      <ul className="mt-3 flex flex-col">
        {links.map((item) => (
          <li key={item.to}>
            <NavLink
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-(--dur-feedback)',
                  isActive
                    ? 'bg-brand-green-500/10 text-brand-green-700 dark:text-brand-green-300'
                    : 'text-text-secondary hover:bg-surface-200/70 hover:text-text-primary'
                )
              }
            >
              {t.nav[item.key]}
              <ArrowUpRight
                aria-hidden="true"
                className="size-4 shrink-0 opacity-0 transition-opacity duration-(--dur-feedback) group-hover:opacity-100 motion-reduce:transition-none rtl:-scale-x-100"
              />
            </NavLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
