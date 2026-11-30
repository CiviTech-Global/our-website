import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * GSAP with the ScrollTrigger plugin registered, once, at the module level.
 *
 * Every public-page animation imports gsap from here rather than from 'gsap'
 * directly, so a component can never tween with a `scrollTrigger` config and
 * hit the "ScrollTrigger is not registered" runtime error. The dashboards
 * import nothing from this module, and `manualChunks` in vite.config keeps
 * gsap, lenis and framer-motion out of the vendor chunk the landing page
 * downloads first — they ride in the same lazy chunk as the pages that use
 * them.
 */
gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };
