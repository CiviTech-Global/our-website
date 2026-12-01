import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Code2, Compass, Layers, Palette } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { NumberTicker } from '@/components/ui/NumberTicker';

/**
 * The services bento: four tiles on a three-column grid (one column on
 * mobile), the large "custom software development" tile spanning two columns
 * with the gradient card edge — the studio's core offer.
 *
 * The 2.0 tiles carry live previews: each card contains a small working
 * widget that shows the discipline instead of describing it — an
 * architecture graph breathing under load for the software tile, tokens and
 * a morphing wireframe for design, a compiling terminal for engineering,
 * and a drawing sparkline with a counted KPI for strategy. All of them are
 * pure CSS/SVG loops (no JavaScript, no library), aria-hidden, and the
 * global reduced-motion switch stills every one of them at a final frame.
 */
export function ServicesBento() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const tiles = [
    { icon: Layers, title: t.home.serviceCustomTitle, desc: t.home.serviceCustomDesc, span: true, hero: true, preview: <ArchGraph /> },
    { icon: Palette, title: t.home.serviceDesignTitle, desc: t.home.serviceDesignDesc, span: false, preview: <DesignTokens /> },
    { icon: Code2, title: t.home.serviceDevTitle, desc: t.home.serviceDevDesc, span: false, preview: <Terminal /> },
    { icon: Compass, title: t.home.serviceStrategyTitle, desc: t.home.serviceStrategyDesc, span: true, preview: <Sparkline /> },
  ];
  return (
    <section className="py-12">
      <AnimatedSection className="mb-10">
        <p className="eyebrow">{t.home.servicesEyebrow}</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold text-text-primary sm:text-4xl">
          {t.home.servicesTitle}
        </h2>
        <p className="mt-3 max-w-2xl text-text-secondary">{t.home.servicesSubtitle}</p>
      </AnimatedSection>
      {/* 2+1 / 1+2 on the three-column grid: the hero tile opens the bento and
          the strategy tile closes it, so no cell is left empty. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {tiles.map((tile, i) => (
          <AnimatedSection
            key={tile.title}
            delay={i * 0.08}
            className={`h-full ${tile.span ? 'lg:col-span-2' : ''}`}
          >
            <SpotlightCard
              as="article"
              className={`ct-lift flex h-full flex-col rounded-3xl p-7 ${
                tile.hero
                  ? 'card-edge sm:p-9'
                  : 'border border-border-default bg-surface-50 shadow-soft'
              }`}
            >
              {/* The live preview rides above the copy: the tile shows, not
                  tells. Decorative — the copy below is the accessible text. */}
              <div aria-hidden="true" className="mb-5">{tile.preview}</div>
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-green-50 text-brand-green-700 dark:bg-brand-green-400/10 dark:text-brand-green-300">
                <tile.icon className="size-6" aria-hidden="true" />
              </span>
              <h3
                className={`mt-5 font-bold text-text-primary ${
                  tile.hero ? 'text-2xl sm:text-3xl' : 'text-xl'
                }`}
              >
                {tile.title}
              </h3>
              <p className="mt-2 flex-1 text-sm leading-7 text-text-secondary">{tile.desc}</p>
              <Link
                to="/services"
                className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-brand-green-700 underline-offset-4 hover:underline dark:text-brand-green-300"
              >
                {t.home.servicesCta}
                <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </SpotlightCard>
          </AnimatedSection>
        ))}
      </div>
    </section>
  );
}

/**
 * The architecture graph: a core with four services around it, links
 * marching with data. 260×96, in theme tokens.
 */
function ArchGraph() {
  const nodes = [
    { x: 32, y: 20, label: 'API' },
    { x: 32, y: 76, label: 'DB' },
    { x: 228, y: 20, label: 'WEB' },
    { x: 228, y: 76, label: 'APP' },
  ];
  return (
    <div dir="ltr">
      <svg viewBox="0 0 260 96" className="h-24 w-full max-w-sm">
      {/* The links: dashed strokes marching from the edges to the core. */}
      {nodes.map((node) => (
        <line
          key={node.label}
          x1={node.x}
          y1={node.y}
          x2="130"
          y2="48"
          className="stroke-brand-green-400/60 dark:stroke-brand-green-300/50"
          strokeWidth="1.5"
          strokeDasharray="4 6"
        />
      ))}
      <g>
        {nodes.map((node, i) => (
          <circle
            key={node.label}
            r="2.2"
            fill="currentColor"
            className="text-brand-green-500 dark:text-brand-green-300"
          >
            <animateMotion
              dur="2.8s"
              repeatCount="indefinite"
              path={`M ${node.x} ${node.y} L 130 48`}
              begin={`${(i * 0.7).toFixed(1)}s`}
            />
          </circle>
        ))}
      </g>
      {/* The core. */}
      <rect
        x="112"
        y="34"
        width="36"
        height="28"
        rx="8"
        className="fill-brand-green-50 stroke-brand-green-400 dark:fill-brand-green-400/10 dark:stroke-brand-green-300"
        strokeWidth="1.5"
      />
      <circle cx="130" cy="48" r="5" className="bento-node fill-brand-green-500 dark:fill-brand-green-300" />
      {nodes.map((node, i) => (
        <g key={node.label}>
          <rect
            x={node.x - 16}
            y={node.y - 10}
            width="32"
            height="20"
            rx="6"
            className="fill-surface-50 stroke-border-default dark:fill-surface-100"
            strokeWidth="1"
          />
          <text
            x={node.x}
            y={node.y + 3.5}
            textAnchor="middle"
            className="fill-text-secondary"
            fontSize="8"
            fontFamily="ui-monospace, monospace"
          >
            {node.label}
          </text>
          <circle
            cx={node.x + 16}
            cy={node.y - 10}
            r="2.5"
            className="bento-node fill-brand-amber-400"
            style={{ animationDelay: `${i * 0.45}s` }}
          />
        </g>
      ))}
      </svg>
    </div>
  );
}

/** Design tokens: four swatches and a wireframe that quietly redraws itself. */
function DesignTokens() {
  const swatches = [
    'bg-brand-green-400',
    'bg-brand-amber-400',
    'bg-brand-lapis-400',
    'bg-brand-red-300',
  ];
  return (
    <div className="flex h-24 items-center gap-4">
      <div className="flex flex-col gap-1.5" aria-hidden="true">
        {swatches.map((swatch) => (
          <span key={swatch} className={`size-6 rounded-lg ${swatch} shadow-soft`} />
        ))}
      </div>
      <div className="bento-morph relative h-20 flex-1 overflow-hidden rounded-xl border border-border-default bg-surface-50 dark:bg-surface-100">
        {/* State A: a card wireframe. */}
        <div className="absolute inset-3 flex flex-col gap-1.5 bento-morph-a">
          <span className="h-2 w-1/2 rounded-full bg-surface-300" />
          <span className="h-1.5 w-3/4 rounded-full bg-surface-200" />
          <span className="h-1.5 w-2/3 rounded-full bg-surface-200" />
          <span className="mt-auto h-4 w-16 rounded-md bg-brand-green-300/70" />
        </div>
        {/* State B: the same block as a form. */}
        <div className="absolute inset-3 flex flex-col gap-1.5 bento-morph-b">
          <span className="h-1.5 w-1/3 rounded-full bg-surface-300" />
          <span className="h-4 rounded-md border border-border-default bg-surface-50" />
          <span className="h-1.5 w-1/4 rounded-full bg-surface-300" />
          <span className="h-4 rounded-md border border-border-default bg-surface-50" />
        </div>
      </div>
    </div>
  );
}

/** The terminal: three lines that type, hold, and type again. LTR content. */
function Terminal() {
  return (
    <div
      dir="ltr"
      className="h-24 w-full max-w-sm rounded-xl border border-border-default bg-surface-950 p-3 font-mono text-[11px] leading-5 text-surface-100 shadow-soft"
    >
      <div className="mb-1.5 flex gap-1">
        <span className="size-2 rounded-full bg-brand-red-400/80" />
        <span className="size-2 rounded-full bg-brand-amber-400/80" />
        <span className="size-2 rounded-full bg-brand-green-400/80" />
      </div>
      <p className="bento-type-1 overflow-hidden whitespace-nowrap text-brand-green-300">
        $ vite build
      </p>
      <p className="bento-type-2 overflow-hidden whitespace-nowrap text-surface-100/80">
        ✓ 1284 modules transformed
      </p>
      <p className="bento-type-3 overflow-hidden whitespace-nowrap text-brand-amber-300">
        ✓ built in 1.42s <span className="bento-caret">▌</span>
      </p>
    </div>
  );
}

/** The strategy sparkline: a trend drawing itself, with a counted KPI. */
function Sparkline() {
  return (
    <div className="flex h-24 items-end gap-5">
      <div>
        <p className="text-2xl font-bold text-text-primary">
          <NumberTicker value={98} />٪
        </p>
        <p className="text-xs text-text-secondary">Lighthouse</p>
      </div>
      <div dir="ltr" className="h-16 flex-1">
        <svg viewBox="0 0 160 64" className="h-full w-full" aria-hidden="true">
          <path
            d="M4 54 C 24 50, 32 30, 52 34 S 84 52, 100 38 S 128 10, 156 14"
            fill="none"
            className="stroke-brand-green-500 dark:stroke-brand-green-300"
            strokeWidth="2.5"
            strokeLinecap="round"
            pathLength="100"
            style={{
              strokeDasharray: 100,
              strokeDashoffset: 100,
              animation: 'bento-draw 3.2s var(--ease-expressive-enter) 0.2s infinite both',
            }}
          />
          <circle cx="156" cy="14" r="3" className="fill-brand-amber-400 bento-node" />
        </svg>
      </div>
    </div>
  );
}
