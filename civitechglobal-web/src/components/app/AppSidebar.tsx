import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { ChevronDown, PanelLeftClose, Search, X } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { BrandMark } from '@/components/ui/BrandMark';
import { cn } from '@/lib/utils';
import { formatCount, moduleCount, searchScreens, type NavItem, type NavModule } from './navigation';
import { UserMenu } from './UserMenu';

/**
 * The dashboard's one navigation column.
 *
 * Every area of the panel is listed by name, and the area the reader is in is
 * open. There is no icon rail, no tooltip and nothing tucked away: a screen is
 * either on the list, or one click on its area away, or found by typing part
 * of its name into the field on top (Ctrl K from anywhere).
 */
export function AppSidebar({
  panelTitle,
  panel,
  modules,
  activeId,
  homeTo,
  focusSearch,
  onNavigate,
  onHide,
  onCloseDrawer,
}: {
  panel: 'user' | 'admin';
  panelTitle: string;
  modules: NavModule[];
  activeId: string | undefined;
  homeTo: string;
  /** Changes each time Ctrl K is pressed: the field takes the focus. */
  focusSearch: number;
  onNavigate: () => void;
  onHide: () => void;
  /** Present only while the sidebar is the mobile drawer. */
  onCloseDrawer?: () => void;
}) {
  const { t } = useLocale();
  const navigate = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(activeId ? [activeId] : []));

  // Arriving in another area opens it. Adjusted while rendering, so the list
  // never paints once with the current screen folded away.
  const [previousId, setPreviousId] = useState(activeId);
  if (previousId !== activeId) {
    setPreviousId(activeId);
    if (activeId) setOpen(new Set([activeId]));
  }

  useEffect(() => {
    if (focusSearch > 0) searchRef.current?.focus();
  }, [focusSearch]);

  const found = useMemo(() => searchScreens(modules, query), [modules, query]);
  const searching = query.trim() !== '';

  const leave = () => {
    setQuery('');
    onNavigate();
  };

  const toggle = (id: string) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };

  return (
    <div className="flex h-full w-68 shrink-0 flex-col border-e border-app-border bg-app-panel">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-app-border-light ps-4 pe-2">
        <Link to={homeTo} onClick={leave} className="flex min-w-0 items-center gap-2.5 rounded-lg">
          <BrandMark className="size-8 shrink-0 object-contain" />
          <span className="truncate text-body-lg font-semibold text-app-text">{panelTitle}</span>
        </Link>
        <button
          type="button"
          onClick={onCloseDrawer ?? onHide}
          aria-label={onCloseDrawer ? t.app.closeMenu : t.app.collapseSidebar}
          className="app-key-flat flex size-9 shrink-0 items-center justify-center text-app-icon"
        >
          {onCloseDrawer ? (
            <X className="size-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          )}
        </button>
      </div>

      <form
        role="search"
        className="relative shrink-0 px-3 pt-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!searching || !found[0]) return;
          navigate(found[0].item.to);
          leave();
        }}
      >
        <Search
          className="pointer-events-none absolute start-6 top-[1.6rem] size-4 -translate-y-px text-app-icon"
          aria-hidden="true"
        />
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && query) {
              // Clears the field first; a second Escape closes the drawer.
              event.stopPropagation();
              event.nativeEvent.stopImmediatePropagation();
              setQuery('');
            }
          }}
          aria-label={t.dashNav.findScreen}
          placeholder={t.dashNav.findScreen}
          aria-keyshortcuts="Control+K Meta+K"
          autoComplete="off"
          className="h-10 w-full rounded-lg border border-app-border bg-app-subtle ps-9 pe-3 text-body text-app-text placeholder:text-app-text-3 [&::-webkit-search-cancel-button]:hidden"
        />
      </form>

      <nav aria-label={t.app.mainNavigation} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {searching ? (
          <>
            <p role="status" className={found.length > 0 ? 'sr-only' : 'px-2 py-6 text-center text-body text-app-text-3'}>
              {found.length > 0 ? t.command.results.replace('{count}', String(found.length)) : t.dashNav.noScreen}
            </p>
            <ul className="flex flex-col gap-0.5">
              {found.map(({ item, module }) => (
                <li key={item.to}>
                  <SidebarLink item={item} area={module.label} onNavigate={leave} />
                </li>
              ))}
            </ul>
          </>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {modules.map((module, index) =>
              index === 0 ? (
                // Home needs no heading over it: its screens are the top of the list.
                <li key={module.id} className="mb-2 border-b border-app-border-light pb-2">
                  <ModuleScreens module={module} onNavigate={leave} />
                </li>
              ) : (
                <Area
                  key={module.id}
                  module={module}
                  current={module.id === activeId}
                  open={open.has(module.id)}
                  onToggle={() => toggle(module.id)}
                  onNavigate={leave}
                />
              ),
            )}
          </ul>
        )}
      </nav>

      <div className="shrink-0 border-t border-app-border-light p-2">
        <UserMenu panel={panel} />
      </div>
    </div>
  );
}

/** One area of the panel: its name, what waits inside it, and its screens. */
function Area({
  module,
  current,
  open,
  onToggle,
  onNavigate,
}: {
  module: NavModule;
  current: boolean;
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}) {
  const listId = useId();
  const waiting = moduleCount(module);

  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className={cn(
          'flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-start text-body font-semibold hover:bg-app-hover [&_svg]:size-4 [&_svg]:shrink-0',
          current ? 'text-app-text [&_svg]:text-app-primary' : 'text-app-text-2 [&_svg]:text-app-icon',
        )}
      >
        {module.icon}
        <span className="min-w-0 flex-1 truncate">{module.label}</span>
        {/* Open, each screen carries its own number. */}
        {!open && <Count value={waiting} />}
        <ChevronDown
          className={cn('transition-transform duration-(--dur-feedback)', !open && '-rotate-90 rtl:rotate-90')}
          aria-hidden="true"
        />
      </button>
      <div id={listId} hidden={!open} className="mb-2 ms-5 border-s border-app-border-light ps-2">
        {module.banner}
        <ModuleScreens module={module} onNavigate={onNavigate} plain />
      </div>
    </li>
  );
}

function ModuleScreens({ module, plain, onNavigate }: { module: NavModule; plain?: boolean; onNavigate: () => void }) {
  return module.sections.map((section) => (
    <div key={section.id} role={section.label ? 'group' : undefined} aria-label={section.label}>
      {section.label && <p className="px-2 pb-0.5 pt-3 text-label text-app-text-3">{section.label}</p>}
      <ul className="flex flex-col gap-0.5">
        {section.items.map((item) => (
          <li key={item.to}>
            <SidebarLink item={plain ? { ...item, icon: null } : item} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </div>
  ));
}

function SidebarLink({ item, area, onNavigate }: { item: NavItem; area?: string; onNavigate: () => void }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-1.5 text-body [&_svg]:size-4 [&_svg]:shrink-0',
          isActive
            ? 'bg-app-primary-soft font-semibold text-app-text [&_svg]:text-app-primary'
            : 'text-app-text-2 hover:bg-app-hover hover:text-app-text [&_svg]:text-app-icon',
        )
      }
    >
      {item.icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{item.label}</span>
        {area && <span className="block truncate text-caption font-normal text-app-text-3">{area}</span>}
      </span>
      <Count value={item.count ?? 0} />
    </NavLink>
  );
}

function Count({ value }: { value: number }) {
  const { locale } = useLocale();
  if (value <= 0) return null;
  return (
    <span className="app-readout inline-flex h-5 min-w-[22px] items-center justify-center px-1.5 text-caption font-semibold">
      {formatCount(value, (n) => (locale === 'fa' ? toPersianDigits(n) : String(n)))}
    </span>
  );
}
