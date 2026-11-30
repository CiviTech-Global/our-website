import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

export interface ClipTab {
  id: string;
  label: string;
  count?: number | string;
}

/**
 * Emil Kowalski's duplicate-layer `clip-path` tab switcher.
 *
 * Two identical tracks are stacked. The bottom track renders every tab in
 * its inactive style and holds the real interactive buttons; the top track
 * renders the same tabs in active style, is `aria-hidden`, ignores pointers,
 * and is *clipped* — `clip-path: inset(...)` — to exactly the selected tab's
 * rectangle. Switching tabs animates the clip rectangle from the old tab to
 * the new one with an ease-in-out, not the text colour and not the
 * background separately: there is no colour bleed mid-transition, no layout
 * shift (clip-path reflows nothing), and no JS animation loop. Under
 * reduced motion the global kill-switch makes the swap instant.
 *
 * The rectangle is measured (`offsetLeft`/`offsetWidth` of the active
 * button), so tabs may have any width; and in RTL the visual order flips,
 * which the measured rectangle absorbs automatically — no hardcoded sides.
 *
 * High-frequency switching like this is sub-200ms, per the same frequency
 * rule that keeps toolbar controls quiet.
 */
export function ClipPathTabs({
  tabs,
  value,
  onChange,
  label,
  className,
}: {
  tabs: ClipTab[];
  value: string;
  onChange: (id: string) => void;
  /** Accessible name for the tablist. */
  label: string;
  className?: string;
}) {
  const { locale } = useLocale();
  const isRtl = locale === 'fa' || document.documentElement.dir === 'rtl';
  const trackRef = useRef<HTMLDivElement>(null);
  const [clip, setClip] = useState('inset(0 100% 0 100%)');

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const selector = '[data-tab-id="' + CSS.escape(value) + '"]';
    const source =
      track.querySelector<HTMLElement>('.clip-tabs-inactive ' + selector) ??
      track.querySelector<HTMLElement>(selector);
    if (!source) return;
    // Physical rectangles, read the same way in both directions: in RTL the
    // selected tab is rightmost and its left edge is simply larger. The
    // clip is applied to the active layer, which sits 1px inside the track.
    const trackRect = track.getBoundingClientRect();
    const sourceRect = source.getBoundingClientRect();
    const inset = 1; // the active layer's inset
    const left = sourceRect.left - trackRect.left - inset;
    const right = trackRect.width - inset * 2 - left - sourceRect.width;
    setClip(`inset(0 ${Math.max(0, right)}px 0 ${Math.max(0, left)}px)`);
  }, [value]);

  useLayoutEffect(() => {
    measure();
  }, [measure, tabs]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  const renderTab = (tab: ClipTab, active: boolean, interactive: boolean) => (
    <button
      key={tab.id}
      type="button"
      role="tab"
      aria-selected={active}
      tabIndex={interactive ? (active ? 0 : -1) : -1}
      data-tab-id={tab.id}
      onClick={interactive ? () => onChange(tab.id) : undefined}
      className={cn(
        'inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors duration-(--duration-fast)',
        active ? 'font-medium' : 'font-normal'
      )}
    >
      <span className="truncate">{tab.label}</span>
      {tab.count !== undefined && (
        <span className="app-tabular shrink-0 text-xs opacity-70">{tab.count}</span>
      )}
    </button>
  );

  const selectedId = tabs.some((tab) => tab.id === value) ? value : tabs[0]?.id;

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={label}
      aria-orientation="horizontal"
      className={cn('clip-tabs relative inline-flex w-full rounded-lg border border-border-default bg-surface-default p-1', className)}
      // The measured rectangle, read by the active layer.
      style={{ '--clip': clip } as React.CSSProperties}
      data-rtl={isRtl || undefined}
    >
      {/* The base: real tabs, inactive styling. */}
      <div className="clip-tabs-inactive flex w-full text-text-secondary">
        {tabs.map((tab) => renderTab(tab, tab.id === selectedId, true))}
      </div>
      {/* The duplicate: active styling, clipped to the selected tab. */}
      <div className="clip-tabs-active pointer-events-none" aria-hidden="true">
        {tabs.map((tab) => renderTab(tab, true, false))}
      </div>
    </div>
  );
}
