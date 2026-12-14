import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { PIN_COLORS, PLACES, type PinDef, type PinPoint } from './worldPins';

interface WorldPinProps {
  pin: PinDef;
  point: PinPoint;
  /** Open the card downward (the pin stands high on the visible stage). */
  below: boolean;
  open: boolean;
  onOpen: (id: string | null) => void;
}

/**
 * One map pin of the world hero, standing where the scene's 3D pin stood.
 *
 * Interactive pins are buttons that open a small listing card (hover with a
 * mouse, tap or Enter elsewhere); the card leads into a section of the
 * platform. Decorative pins only glow and are hidden from assistive tech.
 * The card opens toward the middle of the frame, so a pin near an edge never
 * pushes its card off screen.
 */
export function WorldPin({ pin, point, below, open, onOpen }: WorldPinProps) {
  const { t, locale } = useLocale();
  const cardId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const interactive = Boolean(pin.place);

  // A click (or tap, or Enter) pins the card open until the next click, an
  // outside tap or Escape. Hover only previews it: leaving closes it after a
  // grace period, so the pointer can travel from the pin onto the card and
  // its link. Native listeners: the wrapper is a layout box, not a control.
  const pinnedRef = useRef(false);
  const closeTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!open) pinnedRef.current = false;
  }, [open]);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !interactive) return;
    const enter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      window.clearTimeout(closeTimer.current);
      onOpen(pin.id);
    };
    const leave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || pinnedRef.current) return;
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => {
        if (!pinnedRef.current) onOpen(null);
      }, 450);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !el.hasAttribute('data-open')) return;
      e.stopPropagation();
      pinnedRef.current = false;
      onOpen(null);
      el.querySelector('button')?.focus();
    };
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('keydown', key);
    return () => {
      window.clearTimeout(closeTimer.current);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('keydown', key);
    };
  }, [interactive, onOpen, pin.id]);

  const toggle = () => {
    window.clearTimeout(closeTimer.current);
    // Opened by hover and now clicked: the click pins it rather than closing.
    if (open && !pinnedRef.current) {
      pinnedRef.current = true;
      return;
    }
    pinnedRef.current = !open;
    onOpen(open ? null : pin.id);
  };
  const color = PIN_COLORS[pin.color];
  const style = {
    left: `${point.x * 100}%`,
    top: `${point.y * 100}%`,
    '--pin': color,
    '--s': point.size,
  } as React.CSSProperties;

  if (!pin.place) {
    return (
      <span className="world-pin world-pin--still" style={style} aria-hidden="true">
        <span className="world-pin__bulb" />
      </span>
    );
  }

  const place = PLACES[pin.place];
  const copy = t.home.world.places[pin.place];
  const Icon = place.icon;
  const Arrow = locale === 'fa' ? ArrowLeft : ArrowRight;
  // Open toward the centre: pins in the start third anchor the card's left
  // edge, the end third its right edge. Physical sides: the scene is a
  // picture and does not mirror in right-to-left languages.
  const align = point.x < 0.38 ? 'left' : point.x > 0.62 ? 'right' : 'center';
  return (
    <div ref={wrapRef} className="world-pin" style={style} data-open={open || undefined}>
      <button
        type="button"
        className="world-pin__bulb"
        aria-expanded={open}
        aria-controls={cardId}
        aria-label={copy.title}
        onClick={toggle}
      >
        <Icon className="world-pin__icon" aria-hidden="true" />
      </button>
      <div
        id={cardId}
        role="group"
        aria-label={copy.title}
        inert={!open}
        className={cn('world-card', `world-card--${align}`, below && 'world-card--below')}
      >
        <span className="world-card__chip" aria-hidden="true">
          <Icon className="size-4" />
        </span>
        <p className="world-card__title">{copy.title}</p>
        <p className="world-card__body">{copy.body}</p>
        <Link to={place.to} className="world-card__link">
          {t.home.world.explore}
          <Arrow className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
