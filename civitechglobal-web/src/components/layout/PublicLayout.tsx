import { lazy, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';
import { HomeNavbar } from './HomeNavbar';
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
  const { pathname } = useLocation();
  // The page-turn key: the FIRST path segment, not the whole path. Moving
  // between sections rises the new page in; moving within one (a filtered
  // board, /jobs → /jobs/in/tehran, a paged list) keeps the page mounted
  // exactly as before, so filter and scroll state survive. The locale
  // prefix is the router's basename and never appears here; a locale switch
  // is a full navigation and needs no transition.
  const sectionKey = `/${pathname.split('/')[1] ?? ''}`;
  // The home route carries its own navbar (the concept's capsule and side
  // rail); every other public page keeps the shared navigation for now.
  const isHome = pathname === '/';

  return (
    // The public site speaks Bagh at its expressive intensity: slower
    // curves, the garden ground, room for one performance per page.
    <div data-intensity="expressive" className="flex min-h-screen flex-col">
      {/* Renders nothing; behaviour only. Skips itself under reduced motion
          and the footer's pause control. */}
      <Suspense fallback={null}>
        <SmoothScroll />
      </Suspense>
      {/* The capsule navbar everywhere; only the home route floats it over
          the hero (which runs behind it). */}
      <HomeNavbar overlay={isHome} />
      <main className="flex-1">
        {/* The route transition: the incoming page rises a breath (CSS only,
            index.css `.page-turn`). Enter-only — an exit would delay every
            navigation — and inert under reduced motion and the pause
            control. */}
        <div key={sectionKey} className="page-turn">
          <Outlet />
        </div>
        {/* Every public page but the home page ends with its guide, folded.
            The home page explains itself. */}
        {!isHome && <PageHelp />}
      </main>
      <FuturisticFooter />
      {/* The social/shortcut rail — renders nothing until a super admin
          enables it, so public pages are untouched by default. On the home
          route the rail also carries the help icon. */}
      <SocialRail showHelp={isHome} />
    </div>
  );
}
