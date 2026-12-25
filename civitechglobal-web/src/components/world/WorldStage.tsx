import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocale } from '@/i18n/LocaleProvider';
import { isWebGLAvailable } from '@/components/three/webgl';
import { cn } from '@/lib/utils';
import { FRAMES, type FrameKey } from './worldFrames';

const EmblemCanvas = lazy(() => import('./EmblemCanvas'));

/**
 * The world hero's stage: the city of the Blender scene, in depth layers.
 *
 * The frame is the render's own aspect (16:9 on landscape screens, 9:16 on
 * portrait ones) scaled to cover the hero, so every layer and the live emblem
 * share one coordinate system. The layers drift with the pointer and sink as the page
 * scrolls, each by its depth — near things move most.
 *
 * Loading order: the three images first (the back layer is the LCP), the
 * rendered emblem with them; the live emblem's three.js chunk only after the
 * page is idle, and only with WebGL and without Save-Data. Until it is ready
 * the rendered emblem stands in its place, so the first frame is complete.
 */

const PORTRAIT = '(max-aspect-ratio: 1/1)';

type Band = 'back' | 'mid' | 'front';

/** How far each band moves, relative to the others. */
const DEPTH: Record<Band, number> = { back: 0.35, mid: 0.7, front: 1.25 };

function useFrameKey(): FrameKey {
  const query = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PORTRAIT).matches;
  const [tall, setTall] = useState(query);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(PORTRAIT);
    const onChange = () => setTall(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return tall ? 'tall' : 'wide';
}

function wantsLiveEmblem(): boolean {
  if (!isWebGLAvailable()) return false;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !connection?.saveData;
}

export function WorldStage() {
  const { t } = useLocale();
  const frameKey = useFrameKey();
  const frame = FRAMES[frameKey];
  const stageRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [live, setLive] = useState(false);
  const [emblemReady, setEmblemReady] = useState(false);
  // Stable: the canvas rebuilds its renderer when a prop changes identity.
  const onEmblemReady = useCallback(() => setEmblemReady(true), []);

  // The canvas covers the emblem's box with a margin for its lean and glow.
  const region = useMemo(() => {
    const e = frame.emblem;
    const mx = (e.x1 - e.x0) * 0.12;
    const my = (e.y1 - e.y0) * 0.12;
    return { x0: e.x0 - mx, x1: e.x1 + mx, y0: e.y0 - my, y1: e.y1 + my };
  }, [frame]);

  // ---- start the live emblem once the page has settled
  useEffect(() => {
    if (!wantsLiveEmblem()) return;
    const start = () => setLive(true);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 1200);
    return () => clearTimeout(id);
  }, []);

  // ---- parallax: pointer drift + scroll sink, one rAF, idle when still
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const paused = () => document.documentElement.getAttribute('data-motion') === 'paused';
    const target = { x: 0, y: 0 };
    const eased = { x: 0, y: 0, p: 0 };
    let raf = 0;

    const apply = () => {
      raf = 0;
      const rect = stage.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
      eased.x += (target.x - eased.x) * 0.08;
      eased.y += (target.y - eased.y) * 0.08;
      eased.p += (p - eased.p) * 0.25;
      pointer.current = { x: eased.x, y: eased.y };
      for (const band of ['back', 'mid', 'front'] as Band[]) {
        const f = DEPTH[band];
        const tx = -eased.x * f * 1.1;
        const ty = -eased.y * f * 0.7 + eased.p * f * 7;
        const scale = 1.045 + eased.p * f * 0.07;
        for (const el of stage.querySelectorAll<HTMLElement>(`[data-band="${band}"]`)) {
          el.style.transform = `translate3d(${tx}%, ${ty}%, 0) scale(${scale})`;
        }
      }
      const settled =
        Math.abs(target.x - eased.x) < 0.001 && Math.abs(target.y - eased.y) < 0.001 && Math.abs(p - eased.p) < 0.001;
      if (!settled) raf = requestAnimationFrame(apply);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || reduced?.matches || paused()) return;
      const rect = stage.getBoundingClientRect();
      target.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      target.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };
    const onScroll = () => {
      if (reduced?.matches || paused()) return;
      kick();
    };
    apply();
    stage.addEventListener('pointermove', onPointer);
    stage.addEventListener('pointerleave', onLeave);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      stage.removeEventListener('pointermove', onPointer);
      stage.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('scroll', onScroll);
    };
  }, [frameKey]);

  const src = (layer: string) => `/world/${frameKey}-${layer}.webp`;
  const regionStyle = {
    left: `${region.x0 * 100}%`,
    top: `${region.y0 * 100}%`,
    width: `${(region.x1 - region.x0) * 100}%`,
    height: `${(region.y1 - region.y0) * 100}%`,
  };
  const emblemImgStyle = {
    left: `${(-region.x0 / (region.x1 - region.x0)) * 100}%`,
    top: `${(-region.y0 / (region.y1 - region.y0)) * 100}%`,
    width: `${(1 / (region.x1 - region.x0)) * 100}%`,
    height: `${(1 / (region.y1 - region.y0)) * 100}%`,
  };

  return (
    <div ref={stageRef} className="world-stage">
      <div
        className="world-frame"
        style={{ '--ar': frame.width / frame.height } as React.CSSProperties}
      >
        <div data-band="back" className="world-layer">
          <img
            src={src('back')}
            alt={t.home.world.sceneLabel}
            className="world-img"
            fetchPriority="high"
            decoding="async"
            draggable={false}
          />
        </div>
        <div data-band="mid" className="world-layer">
          <img src={src('mid')} alt="" className="world-img" decoding="async" draggable={false} />
          <div className="world-emblem" style={regionStyle}>
            {/* The rendered emblem: the first frame's centrepiece, and the
                fallback when the live one cannot run. */}
            <div className={cn('world-emblem__still', emblemReady && 'is-hidden')}>
              <img src={src('emblem')} alt="" className="absolute max-w-none" style={emblemImgStyle} draggable={false} />
            </div>
            {live && (
              <Suspense fallback={null}>
                <div className={cn('world-emblem__live', emblemReady && 'is-ready')}>
                  <EmblemCanvas
                    key={frameKey}
                    frame={frameKey}
                    region={region}
                    yfov={frame.yfov}
                    pointer={pointer}
                    onReady={onEmblemReady}
                  />
                </div>
              </Suspense>
            )}
          </div>
        </div>
        <div data-band="front" className="world-layer">
          <img src={src('front')} alt="" className="world-img" decoding="async" draggable={false} />
        </div>
      </div>

      {/* Darkens the picture behind the copy. */}
      <div className="world-scrim" aria-hidden="true" />
    </div>
  );
}
