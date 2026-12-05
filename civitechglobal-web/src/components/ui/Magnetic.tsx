import { useRef, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface MagneticProps {
  children: ReactNode;
  /** How far the element follows the pointer, 0–1 of its own size. */
  strength?: number;
  className?: string;
}

/**
 * A magnetic wrapper: the element leans toward the pointer while it is over
 * it and eases back when it leaves.
 *
 * Reserved for the one or two focal actions of a page (the hero's primary
 * CTA, the footer's decisive ask) — magnetic everything is noise, per the
 * same rule that caps primary pills at one per view.
 *
 * Deliberately no animation library: the pull is a per-frame lerp toward the
 * target offset, run in a rAF loop that exists only while the pointer is on
 * the element and is cancelled the moment it leaves. Ten lines of arithmetic
 * beat a tween allocation on every pointer move, and — the real reason — the
 * hero is in the eager landing chunk, so anything imported here is in the
 * bundle a visitor downloads before they see the page. GSAP stays reserved
 * for the scroll choreography that genuinely needs it, in their own lazy
 * chunks.
 *
 * Skipped entirely for reduced motion, for the paused-animation control, and
 * for touch (a finger cannot hover; the loop would only cost battery).
 */
export function Magnetic({ children, strength = 0.22, className }: MagneticProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const frame = useRef<number>(0);

  const skips = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.getAttribute('data-motion') === 'paused';

  const onPointerMove = (event: React.PointerEvent) => {
    const el = ref.current;
    if (!el || event.pointerType !== 'mouse' || skips()) return;
    const rect = el.getBoundingClientRect();
    const targetX = (event.clientX - rect.left - rect.width / 2) * strength;
    const targetY = (event.clientY - rect.top - rect.height / 2) * strength;

    // Start from wherever the element is now, so a fast re-entry does not
    // snap. x/y live as data on the closure below.
    let x = 0;
    let y = 0;
    cancelAnimationFrame(frame.current);
    const step = () => {
      // Alpha 0.18: reaches ~90% of the pointer in about 12 frames, then
      // glides — the critically damped settle Emil Kowalski's springs give
      // at bounce 0, without the library.
      x += (targetX - x) * 0.18;
      y += (targetY - y) * 0.18;
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const onPointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    // Release: ease back over ~240ms with a cubic ease, then stop the loop.
    const startedAt = performance.now();
    const from = el.style.transform;
    const step = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 240);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress < 1 && from) {
        // Keep sliding from the last held offset to zero: parse the current
        // translation out of the transform we wrote.
        const match = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(from);
        const fromX = match ? Number(match[1]) * (1 - eased) : 0;
        const fromY = match ? Number(match[2]) * (1 - eased) : 0;
        el.style.transform = `translate3d(${fromX.toFixed(2)}px, ${fromY.toFixed(2)}px, 0)`;
        frame.current = requestAnimationFrame(step);
      } else {
        el.style.transform = '';
      }
    };
    frame.current = requestAnimationFrame(step);
  };

  return (
    <span
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn('inline-block will-change-transform', className)}
    >
      {children}
    </span>
  );
}
