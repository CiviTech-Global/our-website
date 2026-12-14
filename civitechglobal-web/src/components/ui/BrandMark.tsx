import { cn } from '@/lib/utils';
import glowLogo from '@/assets/logos/rayan-glow.png';
import whiteLogo from '@/assets/logos/concept logo - no bg - white.png';

/**
 * The emblem: colourful on the light theme, white on the dark one, switched
 * with CSS `dark:` classes so it works in the prerendered HTML with no
 * JavaScript. A dark ground inside the light theme (the navbar's night
 * capsule) asks for the white one too: see `.brand-mark` in index.css. Decorative by default — the surrounding link or label carries
 * the accessible name, so a brand mark is never announced twice.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <>
      <img
        src={glowLogo}
        alt=""
        aria-hidden="true"
        decoding="async"
        className={cn('brand-mark__color dark:hidden', className)}
      />
      <img
        src={whiteLogo}
        alt=""
        aria-hidden="true"
        decoding="async"
        className={cn('brand-mark__white hidden dark:block', className)}
      />
    </>
  );
}
