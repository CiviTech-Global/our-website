import { lazy, useEffect, useRef, useState } from 'react';
import { CalendarCheck, ClipboardCheck, BadgeCheck } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { useInView } from '@/lib/motion';
import { isWebGLAvailable } from '@/components/three/webgl';
import { OrbitalMotif } from './OrbitalMotif';

// The scene lives in its own chunk with three.js inside it (see
// manualChunks). It is fetched only when this stage is on screen, WebGL
// exists, and the browser has had a moment to paint the page first.
const BaghNoorCanvas = lazy(() => import('@/components/three/BaghNoorCanvas'));

/**
 * The hero's visual: the 3D Noor scene where the machine can run it, the
 * orbital SVG garden everywhere else.
 *
 * The SVG motif renders first — it is what the prerendered HTML shows, what
 * a browser without WebGL shows, and what jsdom's tests see — and stays on
 * screen until the first WebGL frame has actually landed, so there is never
 * a hole where the visual should be. When the scene is live the SVG fades
 * out and leaves the DOM: two visuals would both cost compositing.
 *
 * Around the stage float the three holographic cards — the same three
 * promises the process timeline makes. They are decorative echoes here:
 * aria-hidden, pointer-transparent, so they never stand between a pointer
 * and the scene behind them, and their copy is read once, in the timeline,
 * not twice.
 */
export function BaghNoorStage() {
  const { t } = useLocale();
  const { ref, inView } = useInView<HTMLDivElement>('160px');
  const [sceneState, setSceneState] = useState<'idle' | 'loading' | 'ready'>('idle');
  const idleRef = useRef<number>(0);

  useEffect(() => {
    if (!inView || sceneState !== 'idle') return;
    if (!isWebGLAvailable()) return;

    // After paint: the hero's text and layout are the LCP; three.js waits
    // for an idle frame before its chunk starts downloading.
    const idle =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(() => setSceneState('loading'))
        : window.setTimeout(() => setSceneState('loading'), 200);
    idleRef.current = typeof idle === 'number' ? idle : 0;
    return () => {
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idleRef.current);
      else clearTimeout(idleRef.current);
    };
  }, [inView, sceneState]);

  const ready = sceneState === 'ready';

  return (
    <div ref={ref} className="relative mx-auto aspect-square w-full max-w-md lg:max-w-[36rem]">
      {/* The fallback garden: instant, theme-aware, gone once the scene is. */}
      <div
        aria-hidden={ready}
        className={`size-full transition-opacity duration-(--dur-reveal) ${
          ready ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <OrbitalMotif />
      </div>

      {/* The scene, mounted for good once it has started; it renders nothing
          until its first frame, and the SVG fades out as `ready` lands. */}
      {sceneState !== 'idle' && (
        <div className="absolute inset-0">
          <BaghNoorCanvas
            label={t.home.heroSceneLabel}
            onReady={() => setSceneState('ready')}
          />
        </div>
      )}

      {/* The floating telemetry: the studio's three promises, as glass. */}
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <HoloCard
          icon={CalendarCheck}
          title={t.home.promise2Title}
          className="holo-float-a top-[4%] start-[-2%] w-44 sm:w-52"
        >
          <HoloBars />
        </HoloCard>
        <HoloCard
          icon={BadgeCheck}
          title={t.home.promise3Title}
          className="holo-float-b end-[-3%] top-[42%] w-44 sm:w-52"
        >
          <HoloPrice />
        </HoloCard>
        <HoloCard
          icon={ClipboardCheck}
          title={t.home.promise1Title}
          className="holo-float-c bottom-[2%] start-[8%] w-44 sm:w-52"
        >
          <HoloLed />
        </HoloCard>
      </div>
    </div>
  );
}

function HoloCard({
  icon: Icon,
  title,
  children,
  className,
}: {
  icon: typeof CalendarCheck;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`holo-card absolute px-3.5 py-3 ${className ?? ''}`}>
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-brand-green-50 text-brand-green-700 dark:bg-brand-green-400/10 dark:text-brand-green-300">
          <Icon className="size-4" />
        </span>
        <p className="text-xs font-bold text-text-primary">{title}</p>
      </div>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/** Four bars, a week of demos, gently rising and falling. */
function HoloBars() {
  return (
    <div className="flex h-6 items-end gap-1">
      {[0, 1, 2, 3].map((bar) => (
        <span
          key={bar}
          className="holo-bar w-3 rounded-sm bg-brand-green-400/80 dark:bg-brand-green-300/70"
          style={{ '--bar': bar } as React.CSSProperties}
        />
      ))}
    </div>
  );
}

/** A fixed price, filled to one hundred per cent, with the check beside it. */
function HoloPrice() {
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-200 dark:bg-surface-300/60">
        <span className="holo-fill block h-full rounded-full bg-brand-amber-400" />
      </div>
      <BadgeCheck className="size-4 text-brand-green-600 dark:text-brand-green-300" />
    </div>
  );
}

/** The board is live: one lit LED and two quiet rows. */
function HoloLed() {
  return (
    <div className="flex items-center gap-2">
      <span className="app-led holo-led" />
      <span className="h-1 w-16 rounded-full bg-surface-300 dark:bg-surface-300/70" />
      <span className="h-1 w-9 rounded-full bg-surface-300/70 dark:bg-surface-300/40" />
    </div>
  );
}
