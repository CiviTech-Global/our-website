import { useRef, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  /** Colour of the border spotlight: any CSS colour. Defaults to firouzeh. */
  color?: string;
  /** Rendered element. Articles and list items use `as`. */
  as?: 'div' | 'article' | 'li' | 'section';
  style?: CSSProperties;
}

/**
 * A card whose edge lights up where the pointer is, and whose interior
 * carries a soft pool of the same light.
 *
 * The pointer's position is written straight to `--mouse-x` / `--mouse-y` on
 * the element — no React state, no re-render per pixel; the gradients in
 * index.css read the variables on the compositor. The effect itself only
 * arms behind `(hover: hover) and (pointer: fine)`: a phone has no pointer
 * to track, so its cards keep the plain quiet edge and pay for nothing.
 *
 * `--spotlight-color` can be set per subtree (the vertical accent system
 * uses it), which is why the colour arrives as a property and not a class.
 */
export function SpotlightCard({
  children,
  className,
  color,
  as: Tag = 'div',
  style,
}: SpotlightCardProps) {
  const ref = useRef<HTMLElement | null>(null);

  const onPointerMove = (event: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mouse-x', `${event.clientX - rect.left}px`);
    el.style.setProperty('--mouse-y', `${event.clientY - rect.top}px`);
  };

  // The polymorphic tag: typed loosely on purpose, so one ref and one set of
  // props serve every element it can render as.
  const Component = Tag as React.ElementType;

  return (
    <Component
      ref={ref}
      onPointerMove={onPointerMove}
      style={{ ...(color ? { '--spotlight-color': color } : null), ...style } as CSSProperties}
      className={cn('spotlight-card', className)}
    >
      {children}
    </Component>
  );
}
