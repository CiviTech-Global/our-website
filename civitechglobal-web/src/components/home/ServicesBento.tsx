import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Code2, Compass, Layers, Palette } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';
import { cn } from '@/lib/utils';

/**
 * What we build: four disciplines on a three-column grid, after the design
 * samples' feature cards. Each card opens on a dotted panel holding the
 * discipline's raised icon tile, then the title, the copy and the way on.
 * The custom-software card opens the grid and the strategy card closes it,
 * each spanning two columns, so no cell is left empty at any breakpoint.
 */
export function ServicesBento() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const tiles = [
    { icon: Layers, title: t.home.serviceCustomTitle, desc: t.home.serviceCustomDesc, wide: true, tile: 'var(--color-brand-lapis-600)' },
    { icon: Palette, title: t.home.serviceDesignTitle, desc: t.home.serviceDesignDesc, wide: false, tile: 'var(--color-brand-amber-700)' },
    { icon: Code2, title: t.home.serviceDevTitle, desc: t.home.serviceDevDesc, wide: false, tile: 'var(--color-brand-green-700)' },
    { icon: Compass, title: t.home.serviceStrategyTitle, desc: t.home.serviceStrategyDesc, wide: true, tile: 'var(--color-brand-lapis-600)' },
  ];

  return (
    <section id="services" className="scroll-mt-24 py-16 lg:py-24">
      <SectionHead eyebrow={t.home.servicesEyebrow} title={t.home.servicesTitle} subtitle={t.home.servicesSubtitle} />

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile, i) => (
          <AnimatedSection
            key={tile.title}
            delay={i * 0.06}
            className={cn('h-full', tile.wide && 'md:col-span-2 lg:col-span-2')}
          >
            <article className="aura-card aura-lift flex h-full flex-col p-3">
              <div className="aura-dots flex h-36 items-center justify-center rounded-[1.5rem] sm:h-44">
                <span className="aura-tile aura-tile--lg" style={{ '--tile': tile.tile } as CSSProperties}>
                  <tile.icon aria-hidden="true" />
                </span>
              </div>
              <div className="flex flex-1 flex-col px-4 pb-4 pt-6 sm:px-5">
                <h3 className={cn('font-display font-semibold text-text-primary', tile.wide ? 'text-2xl' : 'text-xl')}>
                  {tile.title}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-7 text-text-secondary">{tile.desc}</p>
                <Link
                  to="/services"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand-lapis-600 underline-offset-4 hover:underline dark:text-accent-text"
                >
                  {t.home.servicesCta}
                  <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              </div>
            </article>
          </AnimatedSection>
        ))}
      </div>
    </section>
  );
}
