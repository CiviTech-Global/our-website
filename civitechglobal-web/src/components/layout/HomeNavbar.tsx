import { useEffect, useId, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router';
import type { ComponentType } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeInfo,
  BookOpen,
  Briefcase,
  ClipboardList,
  FolderKanban,
  Handshake,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  List,
  LogOut,
  Mail,
  MessagesSquare,
  Moon,
  Newspaper,
  Rocket,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Sun,
  Tags,
  UserRound,
  UserRoundSearch,
  Users,
  UsersRound,
  Wrench,
  X,
} from 'lucide-react';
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

/** One icon per menu destination; a key without one gets the generic mark. */
const MENU_ICONS: Partial<Record<NavLinkItem['key'], ComponentType<{ className?: string }>>> = {
  services: Layers,
  startProject: Rocket,
  portfolio: FolderKanban,
  pricing: Tags,
  about: BadgeInfo,
  team: Users,
  experts: UserRoundSearch,
  customers: HeartHandshake,
  partners: Handshake,
  contact: Mail,
  blog: Newspaper,
  track: ClipboardList,
  jobs: Briefcase,
  freelance: Wrench,
  freelanceServices: Sparkles,
  freelancers: UsersRound,
  books: BookOpen,
  localMarket: Store,
  cart: ShoppingCart,
  insurance: ShieldCheck,
  consult: MessagesSquare,
  joinUs: UsersRound,
  volunteer: HeartHandshake,
};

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
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const { theme, toggleTheme } = useTheme();
  const { user, isAuthenticated, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const homeUrl = isAdmin ? '/admin' : '/dashboard';
  const [open, setOpen] = useState(false);
  // Over the night hero the capsule is night glass; past it, day glass.
  const [overHero, setOverHero] = useState(overlay);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!overlay) return;
    const hero = document.getElementById('top');
    const update = () => {
      const bottom = hero ? hero.getBoundingClientRect().bottom : window.innerHeight;
      setOverHero(bottom > 72);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [overlay]);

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
        'site-header z-40 px-4 sm:px-6 lg:px-8',
        // On the home route the navbar floats over the hero, which runs to
        // the top of the viewport behind it; elsewhere it holds its own row.
        overlay ? 'fixed inset-x-0 top-0 pt-3 sm:pt-4' : 'sticky top-3 sm:top-4'
      )}
    >
      <nav
        aria-label={t.common.brand}
        className={cn(
          'liquid-glass nav-capsule mx-auto flex max-w-[76rem] items-center justify-between gap-3 rounded-full py-2 ps-4 pe-2 shadow-soft',
          overlay && overHero && !open && 'is-night',
        )}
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
                      ? 'bg-accent-soft text-accent-text'
                      : 'text-text-secondary hover:bg-surface-200/70 hover:text-text-primary',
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
            {/* Desktop: the card is the frame and its inner layer scrolls, inset
                from the rounded corners so the scrollbar never runs into them. */}
            <div className="menu-panel-xl xl:ms-auto xl:w-full xl:max-w-[46rem] xl:overflow-hidden xl:p-2">
              <div className="menu-scroll px-5 pb-10 pt-5 sm:px-8 xl:max-h-[min(76dvh,44rem)] xl:overflow-y-auto xl:px-4 xl:py-4">
                {/* Sheet-only chrome: the panel on desktop is dismissed by the
                  trigger, Escape, or a press outside it. */}
                <div className="flex items-center justify-between xl:hidden">
                  <Link
                    to="/"
                    onClick={close}
                    aria-label={t.common.brand}
                    className="flex items-center gap-2 font-semibold"
                  >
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

                <div className="mt-8 grid gap-8 xl:mt-0 xl:grid-cols-2 xl:gap-x-6 xl:gap-y-4">
                  <MenuGroup
                    title={t.nav.groupMain}
                    links={MAIN_LINKS}
                    onNavigate={close}
                    titleId={`${panelId}-title`}
                  />
                  <MenuGroup title={t.nav.groupEcosystem} links={ECOSYSTEM_LINKS} onNavigate={close} />
                </div>

                {/* The one ask, as the featured card of the menu. */}
                <Link
                  to="/start-project"
                  onClick={close}
                  className="aura-featured group mt-6 flex items-center justify-between gap-4 rounded-[1.25rem] px-5 py-4"
                >
                  <span className="flex items-center gap-3">
                    <span className="inline-grid size-9 place-items-center rounded-xl bg-white/15">
                      <Rocket className="size-4" aria-hidden="true" />
                    </span>
                    <span className="font-semibold">{t.nav.startProject}</span>
                  </span>
                  <ArrowIcon
                    className="size-4 transition-transform duration-(--dur-feedback) group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1"
                    aria-hidden="true"
                  />
                </Link>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-5">
                  <LocalePicker variant="inline" />
                  <button type="button" onClick={toggleTheme} className="glass-pill md:hidden">
                    {theme === 'dark' ? (
                      <Sun className="size-4" aria-hidden="true" />
                    ) : (
                      <Moon className="size-4" aria-hidden="true" />
                    )}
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
      <ul className="mt-3 grid gap-0.5">
        {links.map((item) => {
          const Icon = MENU_ICONS[item.key] ?? Layers;
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) => cn('menu-row', isActive && 'is-active')}
              >
                <span className="menu-row__tile">
                  <Icon aria-hidden="true" />
                </span>
                {t.nav[item.key]}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
