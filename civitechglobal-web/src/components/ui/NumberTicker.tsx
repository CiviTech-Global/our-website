import { useEffect, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';

/**
 * A number that counts up from zero once it has mounted, then stays put.
 *
 * Persian renders the count: digits go through toPersianDigits for fa, and
 * the value is meant for a tabular-nums context so nothing jitters as digits
 * change width. The easing is cubic ease-out — the count settles instead of
 * snapping to its last step. One rAF loop, cancelled the moment it finishes
 * or the element unmounts.
 *
 * Reduced motion and the paused-animation control show the final value from
 * the first paint: a number that waits to be counted is a number that has
 * not been read. Callers that also gate the section on scroll reveal
 * (AnimatedSection) already have the in-view trigger; counting on mount
 * keeps the prerendered HTML and the hydrated page showing the same figure.
 */
export function NumberTicker({ value, className }: { value: number; className?: string }) {
  const { locale } = useLocale();
  const frame = useRef<number>(0);

  // Read once, at mount: flipping mid-count would restart the tween.
  const [staticValue] = useState(
    () =>
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.getAttribute('data-motion') === 'paused'
  );

  const [display, setDisplay] = useState(() => (staticValue ? value : 0));

  useEffect(() => {
    if (staticValue) return;

    const startedAt = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      setDisplay(Math.round(value * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [value, staticValue]);

  return (
    <span className={className}>
      {locale === 'fa' ? toPersianDigits(display) : display.toLocaleString(locale)}
    </span>
  );
}
