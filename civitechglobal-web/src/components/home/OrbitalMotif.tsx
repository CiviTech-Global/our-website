import logoSrc from '@/assets/logos/concept logo - no bg - white.png';

/** The points of a regular octagon, flat side up, around the plan's centre. */
function octagon(radius: number): string {
  return Array.from({ length: 8 }, (_, i) => {
    const angle = ((22.5 + i * 45) * Math.PI) / 180;
    return `${(200 + radius * Math.cos(angle)).toFixed(1)},${(200 + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

/**
 * The orbital garden: the SVG fallback for the hero's visual.
 *
 * Concentric dashed rings around the logo, a slowly turning ring of
 * eight-point stars, and two orbiting lights — the garden geometry translated
 * into the studio's orbital language. At the centre, a deep lapis octagonal
 * pool holds the (white) logo, so the mark has real contrast on the light
 * ground instead of floating white-on-plaster. Pure SVG; the spin stops for
 * reduced motion (index.css).
 *
 * It renders first on the page (prerendered HTML), stays while the 3D Noor
 * scene loads behind it (BaghNoorStage), and remains the visual entirely
 * where WebGL does not exist. Extracted from HomeHero for exactly that
 * sharing.
 */
export function OrbitalMotif() {
  const star = 'M0,-26 L7,-9 L26,-9 L11,3 L16,22 L0,11 L-16,22 L-11,3 L-26,-9 L-7,-9 Z';

  return (
    <div className="relative mx-auto aspect-square w-full max-w-md lg:max-w-[34rem]">
      <svg viewBox="0 0 400 400" className="size-full" aria-hidden="true">
        <defs>
          <radialGradient id="hero-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" className="[stop-color:var(--color-brand-green-400)]" stopOpacity="0.28" />
            <stop offset="100%" className="[stop-color:var(--color-brand-green-400)]" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="200" cy="200" r="196" fill="url(#hero-glow)" />
        <circle cx="200" cy="200" r="186" className="fill-none stroke-border-default" />
        <circle
          cx="200"
          cy="200"
          r="162"
          className="fill-none stroke-brand-green-500/50 dark:stroke-brand-green-400/40"
          strokeDasharray="2 8"
          strokeWidth="1.5"
        />
        <circle cx="200" cy="200" r="118" className="fill-none stroke-border-default" />
        <circle
          cx="200"
          cy="200"
          r="94"
          className="fill-none stroke-brand-green-500/60 dark:stroke-brand-green-400/50"
          strokeDasharray="3 7"
          strokeWidth="1.5"
        />
        {/* Orbiting lights on the outer dashed ring (top and bottom). */}
        <circle cx="200" cy="14" r="5" className="fill-brand-green-500" />
        <circle cx="200" cy="386" r="4" className="fill-brand-green-600 dark:fill-brand-green-300" />
        {/* The turning ring of stars. */}
        <g className="ct-spin-slow" style={{ transformOrigin: '200px 200px' }}>
          {Array.from({ length: 8 }, (_, i) => (
            <path
              key={i}
              d={star}
              transform={`rotate(${i * 45 + 22.5} 200 200) translate(200 118) scale(0.32)`}
              className="fill-none stroke-brand-green-500 dark:stroke-brand-green-400"
              strokeWidth="2"
            />
          ))}
        </g>
        {/* The pool: where a Persian garden puts its pavilion, and where the
            eye settles in a symmetric plan — the logo's dark ground. */}
        <polygon points={octagon(96)} className="fill-brand-lapis-600 stroke-brand-lapis-800 dark:fill-brand-lapis-500 dark:stroke-brand-lapis-300" strokeWidth="3" />
        <polygon points={octagon(85)} className="fill-none stroke-white/25" strokeWidth="1.5" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {/* Decorative: the wordmark already sits in the h1 and the navbar. */}
        <img
          src={logoSrc}
          alt=""
          className="ct-pulse-soft w-[34%] object-contain drop-shadow-[0_6px_14px_oklch(20%_0.08_264/0.45)]"
        />
      </div>
    </div>
  );
}
