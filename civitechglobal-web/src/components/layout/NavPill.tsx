import { motion } from 'motion/react';

/**
 * The navbar's active indicator, in its own chunk.
 *
 * Split out of FuturisticNavbar so motion rides a lazily-fetched
 * chunk instead of gating first paint; the pill's `layoutId` works inside
 * its own Suspense boundary — motion shares layout state across the
 * tree, not per boundary.
 */
export function NavPill() {
  return (
    <motion.span
      layoutId="nav-active-pill"
      aria-hidden="true"
      className="absolute inset-0 rounded-full bg-surface-200/80 dark:bg-surface-200/40"
      transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
    />
  );
}
