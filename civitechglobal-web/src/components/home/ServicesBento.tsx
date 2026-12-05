import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Code2, Compass, Layers, Palette } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { displayHeadingClass } from '@/lib/i18nType';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { cn } from '@/lib/utils';

/**
 * What we build: four disciplines on a three-column grid. The custom software
 * tile opens the grid and the strategy tile closes it, each spanning two
 * columns, so the two wide tiles bracket the two narrow ones with no empty
 * cell at any breakpoint. The oversized numerals are decoration; the heading
 * and copy carry the meaning.
 */
export function ServicesBento() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const digits = (n: number) => (locale === 'fa' ? toPersianDigits(n) : `0${n}`);
  const tiles = [
    { icon: Layers, title: t.home.serviceCustomTitle, desc: t.home.serviceCustomDesc, wide: true },
    { icon: Palette, title: t.home.serviceDesignTitle, desc: t.home.serviceDesignDesc, wide: false },
    { icon: Code2, title: t.home.serviceDevTitle, desc: t.home.serviceDevDesc, wide: false },
    { icon: Compass, title: t.home.serviceStrategyTitle, desc: t.home.serviceStrategyDesc, wide: true },
  ];

  return (
    <section id="services" className="scroll-mt-24 py-16 lg:py-24">
      <AnimatedSection className="mb-12 max-w-2xl">
        <p className="eyebrow">{t.home.servicesEyebrow}</p>
        <h2 className={cn('mt-3 font-display text-text-primary', displayHeadingClass(locale))}>
          {t.home.servicesTitle}
        </h2>
        <p className="mt-3 text-text-secondary">{t.home.servicesSubtitle}</p>
      </AnimatedSection>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {tiles.map((tile, i) => (
          <AnimatedSection
            key={tile.title}
            delay={i * 0.06}
            className={cn('h-full', tile.wide && 'md:col-span-2 lg:col-span-2')}
          >
            <article
              className={cn(
                'group relative flex h-full flex-col overflow-hidden rounded-[2rem] p-7 transition-transform duration-(--dur-feedback) hover:-translate-y-1 motion-reduce:transform-none sm:p-9',
                tile.wide ? 'card-edge' : 'border border-border-default bg-surface-50 shadow-soft'
              )}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -end-4 -top-8 font-display text-[9rem] font-extrabold leading-none text-brand-green-500/[0.07] dark:text-brand-green-300/[0.08]"
              >
                {digits(i + 1)}
              </span>
              <span className="relative flex size-12 items-center justify-center rounded-2xl bg-brand-green-50 text-brand-green-700 dark:bg-brand-green-400/10 dark:text-brand-green-300">
                <tile.icon className="size-6" aria-hidden="true" />
              </span>
              <h3 className={cn('relative mt-6 font-bold text-text-primary', tile.wide ? 'text-2xl sm:text-3xl' : 'text-xl')}>
                {tile.title}
              </h3>
              <p className="relative mt-3 flex-1 text-sm leading-7 text-text-secondary">{tile.desc}</p>
              <Link
                to="/services"
                className="relative mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand-green-700 underline-offset-4 hover:underline dark:text-brand-green-300"
              >
                {t.home.servicesCta}
                <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </article>
          </AnimatedSection>
        ))}
      </div>
    </section>
  );
}
