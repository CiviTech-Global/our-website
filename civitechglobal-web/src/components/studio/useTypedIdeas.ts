import { useEffect, useState } from 'react';

const TYPE_MS = 45;
const HOLD_MS = 2200;

const still = () =>
  document.documentElement.getAttribute('data-motion') === 'paused' ||
  Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * One example after another, typed out as a field's placeholder, so a single
 * field shows how wide the question is. It stops for good once `active` is
 * false (the reader has started), and shows the first example, whole, when
 * motion is off.
 */
export function useTypedIdeas(ideas: string[], active: boolean): string {
  const [shown, setShown] = useState({ idea: 0, length: ideas[0].length });

  useEffect(() => {
    if (!active) return;
    const whole = shown.length >= ideas[shown.idea].length;
    const timer = setTimeout(
      () => {
        // Asked at each step, so the footer's pause control works at once.
        if (still()) return setShown((now) => ({ ...now }));
        setShown(whole ? { idea: (shown.idea + 1) % ideas.length, length: 1 } : { ...shown, length: shown.length + 1 });
      },
      whole || still() ? HOLD_MS : TYPE_MS,
    );
    return () => clearTimeout(timer);
  }, [active, ideas, shown]);

  // While still, an example caught half way is shown whole.
  const idea = ideas[shown.idea % ideas.length];
  return active && !still() ? idea.slice(0, shown.length) : idea;
}
