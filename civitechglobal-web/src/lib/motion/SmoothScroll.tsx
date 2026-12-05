import { useEffect } from 'react';
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';

/**
 * Lenis inertial scrolling for the public pages, driven by GSAP's ticker.
 *
 * Why a provider at all: scrubbed ScrollTrigger timelines and an inertial
 * scroller must share one clock, or the scrub stutters against the wheel.
 * Lenis is told not to run its own rAF loop (`autoRaf: false`); the GSAP
 * ticker calls `lenis.raf()` with the same timestamp the tweens get, and
 * `lagSmoothing(0)` keeps a long frame from desyncing the two.
 *
 * Where it must NOT run:
 *  - The dashboards. `AppShell` scrolls inside itself with native scrolling
 *    and the shell never mounts this component — it lives in PublicLayout.
 *  - `prefers-reduced-motion: reduce`. Inertial scrolling is motion; the
 *    reader gets the browser's own instant scrolling, and the global CSS
 *    kill-switch in index.css already handles the visual side.
 *  - The footer's "pause animations" control (`data-motion="paused"` on
 *    <html>). That control freezes CSS keyframes; a MutationObserver on the
 *    attribute pauses GSAP's global timeline and destroys Lenis here, because
 *    GSAP writes inline styles the CSS kill-switch cannot reach.
 *
 * The component renders nothing: it is behaviour, not UI.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const motionPaused = () =>
      document.documentElement.getAttribute('data-motion') === 'paused';

    // The capability check Lenis really needs. Without ResizeObserver (very
    // old browsers, and jsdom, where the route tests run) the scroller would
    // throw on construction — those environments simply keep the browser's
    // own scrolling, which is the graceful degradation the rest of the site
    // uses for IntersectionObserver too.
    const scrollerSupported =
      typeof ResizeObserver === 'function' && typeof IntersectionObserver === 'function';

    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    const start = () => {
      if (lenis || !scrollerSupported || reduceMotion.matches || motionPaused()) return;
      lenis = new Lenis({
        // Slightly under one second: long enough to feel expensive, short
        // enough that a two-page jump does not feel like a detour.
        duration: 0.9,
        // Default ease; the character comes from the duration.
        easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        // Wheel and touch stay native-feeling; no smoothing on touch, where
        // the audience's phones already scroll well and added lag reads as
        // breakage.
        smoothWheel: true,
        syncTouch: false,
        autoRaf: false,
      });
      lenis.on('scroll', ScrollTrigger.update);
      tick = (time) => lenis?.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };

    const stop = () => {
      if (tick) gsap.ticker.remove(tick);
      tick = null;
      lenis?.destroy();
      lenis = null;
    };

    const halt = () => {
      gsap.globalTimeline.pause();
      stop();
    };

    const resume = () => {
      gsap.globalTimeline.play();
      start();
      ScrollTrigger.refresh();
    };

    // The footer's pause control writes the attribute on <html>; watch it
    // rather than coupling the footer to this provider.
    const observer = new MutationObserver(() => {
      if (motionPaused() || reduceMotion.matches) halt();
      else resume();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-motion'],
    });

    const onReduceChange = () => {
      if (reduceMotion.matches) halt();
      else if (!motionPaused()) resume();
    };
    reduceMotion.addEventListener('change', onReduceChange);

    // Initial state: paused controls stay paused; reduced motion means the
    // global timeline never starts (GSAP tweens would otherwise write styles
    // the CSS kill-switch cannot stop).
    if (reduceMotion.matches || motionPaused()) halt();
    else start();

    // Layout is settled by the time this runs (fonts may still swap, which
    // ScrollTrigger also hears about) — one refresh so pinned sections'
    // measurements match the real page.
    ScrollTrigger.refresh();

    // The display face (Estedad) and Vazirmatn swap in after first paint and
    // change measured heights; pinned triggers re-measure once the fonts
    // have truly settled. `document.fonts` is absent in jsdom, hence the
    // guard.
    let fontsCancelled = false;
    if (typeof document.fonts?.ready?.then === 'function') {
      void document.fonts.ready.then(() => {
        if (!fontsCancelled) ScrollTrigger.refresh();
      });
    }

    return () => {
      fontsCancelled = true;
      observer.disconnect();
      reduceMotion.removeEventListener('change', onReduceChange);
      stop();
      // Leave the global timeline running for whatever mounts next: the
      // dashboards use no GSAP, but a paused timeline would be a trap.
      gsap.globalTimeline.play();
      // Triggers owned by unmounted public sections would otherwise leak:
      // ScrollTrigger does not know about React unmounts unless asked.
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
    };
  }, []);

  return null;
}
