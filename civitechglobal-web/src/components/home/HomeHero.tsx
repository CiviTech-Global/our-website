import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarCheck, ChevronDown, ClipboardCheck } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { displayHeroClass, bodyClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { KineticWords } from '@/components/ui/KineticWords';
import { Magnetic } from '@/components/ui/Magnetic';
import { HeroLogo } from './HeroLogo';

/**
 * The hero, in three columns: the promise on the start side, the logo in a
 * ring at the centre, the proof on the end side. The headline is the only
 * display-size type on the page; the right card lists the three commitments a
 * prospect checks first. Below the grid a scroll cue hands over to the page.
 *
 * The three cards stretch to equal height (`items-stretch`), so the grid's
 * shape stays the same when the copy length changes between locales — a
 * longer Persian headline stretches its card instead of resizing the others.
 *
 * The section runs the full viewport width and one viewport tall: the
 * navbar floats over its top edge, the grid takes the room between, and the
 * scroll cue closes it at the bottom — the whole first screen in one view.
 * It sits outside the page frame, its inner container lining up with the
 * frame's edges.
 *
 * On small screens the three stack: headline, logo, commitments. The reading
 * order never depends on the grid, so the DOM order is the same everywhere.
 */
export function HomeHero() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const digits = (n: number) => (locale === 'fa' ? toPersianDigits(n) : `0${n}`);
  const promises = [
    { icon: ClipboardCheck, title: t.home.promise1Title, desc: t.home.promise1Desc },
    { icon: CalendarCheck, title: t.home.promise2Title, desc: t.home.promise2Desc },
    { icon: BadgeCheck, title: t.home.promise3Title, desc: t.home.promise3Desc },
  ];

  return (
    <section
      id="top"
      className="bagh-noor-stage relative w-full overflow-hidden rounded-b-[var(--radius-feature)]"
    >
      {/* The first screen: a little gutter back on the edges, the grid a
          touch narrower than the viewport, one short viewport tall, the
          grid centred in the room between navbar and scroll cue. The cue
          rides above the blur layer that dissolves the stage into the page
          below. */}
      <div className="mx-auto flex min-h-[80svh] w-full max-w-[88rem] flex-col px-4 pb-5 pt-24 sm:px-6 lg:px-8 lg:pt-28">
        <div className="grid flex-1 items-center gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)_minmax(0,1fr)] xl:gap-8">
        <AnimatedSection className="glass h-fit rounded-[2rem] p-7 shadow-soft sm:p-9">
          <p className="bagh-chip mb-6">{t.home.heroEyebrow}</p>
          <KineticWords
            text={t.home.heroTitle}
            className={cn(
              'font-display font-bold text-text-primary',
              displayHeroClass(locale)
            )}
          />
          <p className={cn('mt-5 text-base text-text-secondary', bodyClass(locale))}>
            {t.home.heroSubtitle}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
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
        </AnimatedSection>

        <AnimatedSection delay={0.1} className="flex items-center">
          <HeroLogo />
        </AnimatedSection>

        <AnimatedSection delay={0.2} className="glass rounded-[2rem] p-7 shadow-soft sm:p-9">
          <h2 className="text-sm font-bold text-brand-green-700 dark:text-brand-green-300">
            {t.home.processEyebrow}
          </h2>
          <ol className="mt-6 space-y-6">
            {promises.map((promise, i) => (
              <li key={promise.title} className="flex gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-green-50 text-brand-green-700 dark:bg-brand-green-400/10 dark:text-brand-green-300">
                  <promise.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs tabular-nums text-text-muted">{digits(i + 1)}</p>
                  <h3 className="mt-0.5 text-base font-bold text-text-primary">{promise.title}</h3>
                  <p className={cn('mt-1 text-sm text-text-secondary', bodyClass(locale))}>
                    {promise.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </AnimatedSection>
        </div>
      </div>

      <a
        href="#services"
        className="group relative z-10 mx-auto mb-1 mt-6 flex w-fit items-center gap-3 text-sm font-semibold text-text-secondary"
      >
        <span className="flex size-12 items-center justify-center rounded-full border border-border-default bg-surface-50 shadow-soft transition-colors group-hover:border-brand-green-400 motion-safe:animate-bounce dark:bg-surface-100">
          <ChevronDown className="size-5 text-brand-green-600 dark:text-brand-green-300" aria-hidden="true" />
        </span>
        {t.home.scrollCue}
      </a>

      <div className="progressive-blur" aria-hidden="true" />
    </section>
  );
}
