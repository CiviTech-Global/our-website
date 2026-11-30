import { lazy, Suspense } from 'react';
import { Outlet } from 'react-router';
import { FuturisticNavbar } from './FuturisticNavbar';
import { FuturisticFooter } from './FuturisticFooter';
import { PageHelp } from '@/components/help/PageHelp';
import { SocialRail } from './SocialRail';

// Lenis + GSAP live in their own chunk (manualChunks: 'motion') and mount
// after first paint: inertial scrolling is an enhancement for the second
// second of the visit, not part of the first frame a visitor sees.
const SmoothScroll = lazy(() =>
  import('@/lib/motion/SmoothScroll').then((m) => ({ default: m.SmoothScroll }))
);

export function PublicLayout() {
  return (
    // The public site speaks Bagh at its expressive intensity: slower
    // curves, the garden ground, room for one performance per page.
    <div data-intensity="expressive" className="flex min-h-screen flex-col">
      {/* Renders nothing; behaviour only. Skips itself under reduced motion
          and the footer's pause control. */}
      <Suspense fallback={null}>
        <SmoothScroll />
      </Suspense>
      <FuturisticNavbar />
      <main className="flex-1">
        <Outlet />
        {/* Every public page ends with its guide: what it is, how to use it,
            what it connects to, and its questions. */}
        <PageHelp />
      </main>
      <FuturisticFooter />
      {/* The social/shortcut rail — renders nothing until a super admin
          enables it, so public pages are untouched by default. */}
      <SocialRail />
    </div>
  );
}
