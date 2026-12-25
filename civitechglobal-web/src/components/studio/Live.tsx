import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  Braces,
  CalendarCheck,
  Check,
  CreditCard,
  Database,
  MapPin,
  MessageCircle,
  MousePointer2,
  Smartphone,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Small working products, drawn in CSS: what the studio builds, shown rather
 * than described. Pictures only: they carry no words, so they need no
 * translation, and they are hidden from assistive technology.
 *
 * They move only while on screen, and the footer's pause control and the
 * reduced-motion setting stop them (index.css). At rest each one is a finished
 * picture.
 */
export function LiveStage({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = ref.current;
    if (!stage || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([entry]) => stage.classList.toggle('is-live', entry.isIntersecting));
    watch.observe(stage);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={ref} dir="ltr" aria-hidden="true" className={cn('live', className)}>
      {children}
    </div>
  );
}

const v = (vars: Record<string, string | number>) => vars as CSSProperties;

const Tile = ({ icon: Icon, className, style }: { icon: LucideIcon; className?: string; style?: CSSProperties }) => (
  <span className={cn('live-tile', className)} style={style}>
    <Icon />
  </span>
);

/** A shop in a browser: things on the shelf, and somebody buying one. */
function Web() {
  return (
    <div className="live-box live-window">
      <i className="live-bar" />
      <div className="live-shelf">
        {['#5f7cc4', '#55c6a9', '#e0a04c'].map((color, i) => (
          <b key={color} style={v({ '--c': color, '--i': i })} />
        ))}
      </div>
      <em className="live-buy" />
      <MousePointer2 className="live-pointer live-pointer--buy" />
      <Tile icon={Check} className="live-sold" />
    </div>
  );
}

/** A phone following something on its way. */
function Mobile() {
  return (
    <div className="live-phone">
      <svg viewBox="0 0 130 150">
        <path className="live-streets" d="M0 38H130M0 84H130M0 122H130M34 0V150M82 0V150" />
        <path className="live-route" d="M18 132V84H82V38H112" pathLength={100} />
        <circle className="live-rider" r="6" />
        <MapPin className="live-pin" x={99} y={10} width={26} height={26} />
      </svg>
      <div className="live-sheet">
        <i />
        <i />
        <u>
          <b />
        </u>
        {['#94abea', '#f0b45b', '#66d0b2'].map((color, i) => (
          <p key={color}>
            <b style={v({ '--c': color, '--i': i })} />
            <i />
          </p>
        ))}
      </div>
    </div>
  );
}

/** Everybody's work on one board. */
function Systems() {
  const rows = [
    ['8%', '46%', '#334f92'],
    ['30%', '38%', '#55c6a9'],
    ['18%', '30%', '#e0a04c'],
    ['48%', '44%', '#5f7cc4'],
  ];
  return (
    <div className="live-box live-window">
      <i className="live-bar" />
      <div className="live-plan">
        {rows.map(([start, size, color], i) => (
          <p key={start}>
            <b style={v({ '--s': start, '--w': size, '--c': color, '--i': i })} />
          </p>
        ))}
        <i className="live-today" />
      </div>
    </div>
  );
}

/** Figures that arrive by themselves. */
function Data() {
  return (
    <div className="live-box live-window live-data">
      <div className="live-bars">
        {[38, 56, 44, 72, 60, 92].map((height, i) => (
          <b key={height} style={v({ '--h': `${height}%`, '--i': i })} />
        ))}
      </div>
      <svg viewBox="0 0 60 60">
        <circle cx="30" cy="30" r="22" />
        <circle className="live-share" cx="30" cy="30" r="22" pathLength={100} />
      </svg>
    </div>
  );
}

/** A question, a moment, an answer. */
function Ai() {
  return (
    <div className="live-box live-chat">
      <p className="live-ask">
        <i />
      </p>
      <p className="live-answer">
        <i />
        <i />
        <i />
        <span className="live-typing">
          <b />
          <b />
          <b />
        </span>
      </p>
      <Tile icon={Sparkles} className="live-spark" />
    </div>
  );
}

/** Separate programs, passing things to each other. */
function Integration() {
  const ends: Array<[LucideIcon, string, string]> = [
    [CreditCard, '12%', '18%'],
    [Database, '88%', '18%'],
    [MessageCircle, '12%', '82%'],
    [CalendarCheck, '88%', '82%'],
  ];
  return (
    <div className="live-box live-links">
      <svg viewBox="0 0 240 150" preserveAspectRatio="none">
        <path d="M120 75H29V27M120 75H211V27M120 75H29V123M120 75H211V123" />
      </svg>
      {ends.map(([icon, x, y], i) => (
        <Tile key={i} icon={icon} style={v({ left: x, top: y, '--i': i })} />
      ))}
      <Tile icon={Braces} className="live-hub" />
    </div>
  );
}

/** A shape being got right. */
function Design() {
  return (
    <div className="live-box live-canvas">
      <div className="live-shape">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p>
        {['#203c7f', '#55c6a9', '#e0a04c', '#ebf5ff'].map((color) => (
          <b key={color} style={v({ '--c': color })} />
        ))}
      </p>
      <MousePointer2 className="live-pointer live-pointer--drag" />
    </div>
  );
}

/** The old screen, and the new one drawn over it. */
function Rescue() {
  return (
    <div className="live-box live-swap">
      <div className="live-old">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="live-new">
        <i />
        <b />
        <b />
        <u />
      </div>
      <span className="live-wipe" />
    </div>
  );
}

export const VIGNETTES = { web: Web, mobile: Mobile, systems: Systems, data: Data, ai: Ai, integration: Integration, design: Design, rescue: Rescue };

export type RangeKind = keyof typeof VIGNETTES;

const FLOATERS: Array<[LucideIcon, string]> = [
  [Smartphone, '#203c7f'],
  [BarChart3, '#166b5c'],
  [Sparkles, '#8a5a12'],
  [Bell, '#203c7f'],
  [Braces, '#166b5c'],
  [CalendarCheck, '#203c7f'],
];

/**
 * The samples' loose, tilted icon tiles, around a panel's edges. Each place is
 * [left, top, tilt] in percent and degrees.
 */
export function Floaters({ places, className }: { places: Array<[number, number, number]>; className?: string }) {
  return (
    <LiveStage className={cn('live-floaters', className)}>
      {places.map(([x, y, tilt], i) => {
        const [Icon, color] = FLOATERS[i % FLOATERS.length];
        return (
          <span key={i} className="aura-tile" style={v({ left: `${x}%`, top: `${y}%`, '--r': `${tilt}deg`, '--i': i, '--tile': color })}>
            <Icon />
          </span>
        );
      })}
    </LiveStage>
  );
}
