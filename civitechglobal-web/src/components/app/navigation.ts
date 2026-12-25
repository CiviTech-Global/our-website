import type { ReactNode } from 'react';

/**
 * The shape of a dashboard's navigation.
 *
 * Two levels: a **module** is a whole area of work (intake, the marketplace,
 * the public site) and its **items** are the screens inside it. A module's
 * items are split into labelled sections only when there are enough of them.
 *
 * Kept as plain data so the sidebar, its search and the breadcrumbs all read the
 * same structure — a screen cannot appear in the sidebar under one name and in
 * the breadcrumb trail under another.
 */

export interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  /** Match the path exactly rather than as a prefix. For index routes. */
  end?: boolean;
  /** Something waiting — shown as a chip beside the link. Zero shows nothing. */
  count?: number;
  /** What the screen is for, in one line. Read by the sidebar's search. */
  hint?: string;
}

export interface NavSection {
  id: string;
  /** Only where an area holds enough screens to need parts. */
  label?: string;
  /** What the section is for, in one line. Read by the sidebar's search. */
  hint?: string;
  items: NavItem[];
}

export interface NavModule {
  id: string;
  label: string;
  icon: ReactNode;
  sections: NavSection[];
  /**
   * Something the whole module needs said once, above its sections: the Sell
   * area's seller status, rather than a prompt repeated on every screen.
   */
  banner?: ReactNode;
}

export interface ActiveLocation {
  module: NavModule;
  item: NavItem | null;
}

/** Whether `pathname` is this item's screen, or a screen beneath it. */
export function itemMatches(pathname: string, item: NavItem): boolean {
  const path = pathname.replace(/\/+$/, '') || '/';
  return item.end ? path === item.to : path === item.to || path.startsWith(`${item.to}/`);
}

export function moduleItems(module: NavModule): NavItem[] {
  return module.sections.flatMap((section) => section.items);
}

/**
 * Where the reader is.
 *
 * The longest matching link wins, so `/admin/resumes/123` belongs to "CVs" and
 * not to an `/admin` index link that also prefixes it. A path that matches
 * nothing falls to the first module, which is always the panel's home.
 */
export function resolveActive(pathname: string, modules: NavModule[]): ActiveLocation | null {
  let best: ActiveLocation | null = null;
  let bestLength = -1;

  for (const module of modules) {
    for (const item of moduleItems(module)) {
      if (itemMatches(pathname, item) && item.to.length > bestLength) {
        best = { module, item };
        bestLength = item.to.length;
      }
    }
  }

  if (best) return best;
  return modules[0] ? { module: modules[0], item: null } : null;
}

/** Modules with nothing the reader may open are not shown at all. */
export function visibleModules(modules: NavModule[]): NavModule[] {
  return modules
    .map((module) => ({
      ...module,
      sections: module.sections.filter((section) => section.items.length > 0),
    }))
    .filter((module) => module.sections.length > 0);
}

/** A module's own landing screen: its first link. */
export function moduleHome(module: NavModule): string | null {
  return moduleItems(module)[0]?.to ?? null;
}

/** Everything waiting inside a module: the number beside its name while it is folded. */
export function moduleCount(module: NavModule): number {
  return moduleItems(module).reduce((sum, item) => sum + (item.count ?? 0), 0);
}

/** "99+" past two digits — a chip that grows with the queue stops fitting the row. */
export function formatCount(count: number, localize: (value: number) => string): string {
  return count > 99 ? `${localize(99)}+` : localize(count);
}

/** Letters as a Persian or Arabic keyboard types them, made one; case dropped. */
const fold = (text: string) =>
  text.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\s]+/g, ' ').trim().toLowerCase();

/**
 * Screens whose name, purpose or area holds every word typed, names first.
 */
export function searchScreens(modules: NavModule[], query: string): Array<{ item: NavItem; module: NavModule }> {
  const words = fold(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const holds = (text: string) => words.every((word) => text.includes(word));
  const named: Array<{ item: NavItem; module: NavModule }> = [];
  const related: typeof named = [];
  for (const module of modules) {
    for (const section of module.sections) {
      for (const item of section.items) {
        if (holds(fold(item.label))) named.push({ item, module });
        else if (holds(fold([item.label, item.hint, section.label, section.hint, module.label].filter(Boolean).join(' ')))) {
          related.push({ item, module });
        }
      }
    }
  }
  return [...named, ...related];
}
