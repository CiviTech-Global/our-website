import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Store } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { BAZAAR_APP_URL, bazaarLink } from '@/lib/storeLinks';
import { useAppDownloads } from '@/api/capabilities';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { KineticWords } from '@/components/ui/KineticWords';
import { Magnetic } from '@/components/ui/Magnetic';
import { BaghNoorStage } from './BaghNoorStage';
import { cn } from '@/lib/utils';

/**
 * The hero: a full-bleed garden stage on the Noor ground.
 *
 * The visual is now the 3D scene — the logo as a lit object above the lapis
 * pool, the wave field breathing beneath, nine verticals in orbit — with the
 * SVG garden as its instant fallback (BaghNoorStage). The headline rises
 * word by word (Persian-safe); the primary action is magnetic, the one
 * element on the page allowed to lean toward the pointer.
 */
export function HomeHero() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;

  // The server's store link once it answers; the known one until then, so the
  // prerendered hero carries it. A server with no Bazaar link hides it.
  const downloads = useAppDownloads();
  const bazaar = downloads ? downloads.bazaar : BAZAAR_APP_URL;

  return (
    <section className="bagh-noor-stage relative -mx-4 overflow-hidden rounded-b-[var(--radius-feature)] px-4 pb-24 pt-14 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 lg:pb-28 lg:pt-20">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
        <AnimatedSection>
          <p className="bagh-chip mb-6">{t.home.heroEyebrow}</p>
          {/* The display face (Estedad, D3): the hero headline is the one
              place the brand speaks in its display cut. */}
          <KineticWords
            text={t.home.heroTitle}
            className={cn(
              'max-w-3xl font-display text-[clamp(2.4rem,1.5rem+3.4vw,4.2rem)] font-bold leading-[1.3] text-text-primary'
            )}
          />
          <p className="mt-6 max-w-xl text-lg leading-loose text-text-secondary">
            {t.home.heroSubtitle}
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            {/* The page's one magnetic element: the decisive ask leans toward
                the pointer and springs back — feedback, not a toy. */}
            <Magnetic>
              <Link to="/start-project" className="primary-pill">
                {t.home.heroCtaPrimary}
                <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </Magnetic>
            <Link to="/contact" className="glass-pill">
              {t.home.heroCtaSecondary}
            </Link>
          </div>
          {bazaar && (
            <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={bazaarLink(bazaar, locale)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-surface-950 px-4 py-2 text-sm font-medium text-surface-50 transition hover:opacity-90 dark:bg-surface-50 dark:text-surface-950"
              >
                <Store className="size-4" aria-hidden="true" />
                {t.appDownload.bazaar}
              </a>
              <Link
                to="/app"
                className="text-sm font-semibold text-brand-green-700 underline-offset-4 hover:underline dark:text-brand-green-300"
              >
                {t.appDownload.title}
              </Link>
            </div>
          )}
        </AnimatedSection>

        <AnimatedSection delay={0.12} className="relative">
          <BaghNoorStage />
        </AnimatedSection>
      </div>

      {/* The stage dissolves into the page below: stacked blur strips. */}
      <div className="progressive-blur" aria-hidden="true" />
    </section>
  );
}
