import { useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { ChevronDown, ChevronsUpDown, PanelLeftClose, X } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { cn } from '@/lib/utils';
import { formatCount, itemMatches, splitSections, type NavItem, type NavModule, type NavSection } from './navigation';
import { UserMenu } from './UserMenu';

/**
 * The screens inside the active module.
 *
 * 36px rows at 14px: dense enough that a module with a dozen screens fits
 * without scrolling, and the active screen is marked by a soft turquoise row
 * and a bar on its inner edge rather than a block of colour — the page, not
 * the sidebar, is where the eye should go.
 */
export function AppSidebar({
  panel,
  panelTitle,
  module,
  onNavigate,
  onHide,
  onCloseDrawer,
}: {
  panel: 'user' | 'admin';
  panelTitle: string;
  module: NavModule | undefined;
  onNavigate: () => void;
  onHide: () => void;
  /** Present only while the sidebar is the mobile drawer. */
  onCloseDrawer?: () => void;
}) {
  const { t, locale } = useLocale();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => readCollapsed(panel));
  const [showMore, setShowMore] = useState(() => readFlag(`${MORE_KEY}-${panel}`));
  const { shown, tucked } = module ? splitSections(module, pathname) : { shown: [], tucked: [] };
  const sections: NavSection[] = showMore ? [...shown, ...tucked] : shown;
  const tuckedWaiting = tucked.reduce(
    (sum, section) => sum + section.items.reduce((inner, item) => inner + (item.count ?? 0), 0),
    0,
  );
  const localize = (value: number) => (locale === 'fa' ? toPersianDigits(value) : String(value));

  const toggle = (key: string) => {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
    writeCollapsed(panel, next);
  };

  return (
    <div className="flex h-full w-64 shrink-0 flex-col border-e border-app-border bg-app-panel">
      <div className="app-faceplate flex h-12 shrink-0 items-center justify-between gap-2 ps-4 pe-2">
        <div className="min-w-0">
          <p className="app-label truncate !text-app-text-4">{panelTitle}</p>
          <p className="truncate text-body-lg font-semibold leading-tight text-app-text">{module?.label}</p>
        </div>
        {onCloseDrawer ? (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label={t.app.closeMenu}
            className="app-key flex size-8 items-center justify-center text-app-icon"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onHide}
            aria-label={t.app.collapseSidebar}
            title={t.app.collapseSidebar}
            className="app-key-flat flex size-8 items-center justify-center text-app-icon"
          >
            <PanelLeftClose className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav aria-label={t.app.sectionNavigation} className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        {module?.banner && <div className="mb-3 px-1">{module.banner}</div>}
        {module && sections.map((section, index) => {
          const key = `${module.id}:${section.id}`;
          // The section holding the page on screen is never folded away: the
          // reader would lose the one link that says where they are.
          const holdsCurrent = section.items.some((item) => !item.shortcut && itemMatches(pathname, item));
          const folded = Boolean(section.label) && collapsed.has(key) && !holdsCurrent;
          const waiting = section.items.reduce((sum, item) => sum + (item.count ?? 0), 0);
          const listId = `sidebar-${panel}-${key}`;
          return (
          <div key={section.id} className={cn(index > 0 && 'mt-4')}>
            {section.label && (
              <button
                type="button"
                onClick={() => toggle(key)}
                aria-expanded={!folded}
                aria-controls={listId}
                title={section.hint ?? t.admin.toggleSection}
                className="app-label mb-1 flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-start hover:bg-app-hover"
              >
                <ChevronDown
                  className={cn('size-3.5 shrink-0 transition-transform duration-(--dur-feedback)', folded && '-rotate-90 rtl:rotate-90')}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{section.label}</span>
                {/* Folded, the section still says something is waiting inside. */}
                {folded && waiting > 0 && (
                  <span className="app-readout inline-flex h-[18px] min-w-[20px] items-center justify-center px-1 text-caption font-semibold">
                    {formatCount(waiting, localize)}
                  </span>
                )}
              </button>
            )}
            <ul id={listId} hidden={folded} className="flex flex-col gap-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <SidebarLink item={item} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
          );
        })}

        {/* What the reader has not used yet: one quiet line rather than a
            dozen links, and still one click from all of it. */}
        {tucked.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setShowMore(!showMore);
              writeFlag(`${MORE_KEY}-${panel}`, !showMore);
            }}
            aria-expanded={showMore}
            title={`${t.dashNav.moreToolsHint}
${tucked.map((section) => section.label).filter(Boolean).join(locale === 'fa' ? '، ' : ', ')}`}
            className="mt-4 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-label text-app-text-3 hover:bg-app-hover hover:text-app-text"
          >
            <ChevronsUpDown className="size-4 shrink-0 text-app-icon" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">
              {showMore ? t.dashNav.fewerTools : t.dashNav.moreTools.replace('{count}', localize(tucked.length))}
            </span>
            {!showMore && tuckedWaiting > 0 && (
              <span className="app-readout inline-flex h-[18px] min-w-[20px] items-center justify-center px-1 text-caption font-semibold">
                {formatCount(tuckedWaiting, localize)}
              </span>
            )}
          </button>
        )}
      </nav>

      <div className="shrink-0 border-t border-app-border-light p-2">
        <UserMenu panel={panel} />
      </div>
    </div>
  );
}

const COLLAPSED_KEY = 'ct-sidebar-sections';
const MORE_KEY = 'ct-sidebar-more';

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string, on: boolean): void {
  try {
    if (on) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // Kept for this visit only.
  }
}

/** Which labelled sections the reader has folded, per panel, as "module:section" keys. */
function readCollapsed(panel: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${COLLAPSED_KEY}-${panel}`);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeCollapsed(panel: string, keys: Set<string>): void {
  try {
    localStorage.setItem(`${COLLAPSED_KEY}-${panel}`, JSON.stringify([...keys]));
  } catch {
    // A browser refusing storage keeps the folding for this visit only.
  }
}

function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const { locale } = useLocale();
  const localize = (value: number) => (locale === 'fa' ? toPersianDigits(value) : String(value));

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      title={item.hint}
      className={({ isActive }) =>
        cn(
          'group relative flex h-9 items-center gap-2.5 rounded-lg ps-3 pe-2 text-body transition-[background-color,color] duration-(--dur-feedback) ease-(--ease) [&_svg]:size-4 [&_svg]:shrink-0',
          'before:absolute before:start-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-app-primary before:opacity-0',
          isActive
            ? 'bg-app-primary-soft font-semibold text-app-text before:opacity-100 [&_svg]:text-app-primary'
            : 'text-app-text-2 hover:bg-app-hover hover:text-app-text [&_svg]:text-app-icon hover:[&_svg]:text-app-primary'
        )
      }
    >
      {item.icon}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.count !== undefined && item.count > 0 && (
        <span className="app-readout ms-auto inline-flex h-[20px] min-w-[22px] items-center justify-center px-1.5 text-caption font-semibold">
          {formatCount(item.count, localize)}
        </span>
      )}
    </NavLink>
  );
}
