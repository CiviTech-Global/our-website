import { useRef } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarCheck, ChevronDown, ClipboardCheck, MapPin } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { displayHeroClass, bodyClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { KineticWords } from '@/components/ui/KineticWords';
import { Magnetic } from '@/components/ui/Magnetic';
import { WorldStage } from './WorldStage';

/**
 * The home hero: the Rayan Tamaddon Jahan Gostar world.
 *
 * One viewport of night city — Persepolis columns among glass towers, the
 * emblem glowing at the heart of the plaza, map pins over the businesses the
 * platform connects. The promise sits on a glass panel at the start side
 * (bottom on phones); pins it would cover step aside. The scene is a night
 * scene in both themes, so the hero's type is set light on its own.
 *
 * Below the stage, the three commitments ride up over its lower edge, so the
 * first screen hands over to the page without a hard cut.
 */
export function WorldHero() {
  const { t, locale } = useLocale();
  const copyRef = useRef<HTMLDivElement>(null);
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const digits = (n: number) => (locale === 'fa' ? toPersianDigits(n) : `0${n}`);
  const promises = [
    { icon: ClipboardCheck, title: t.home.promise1Title, desc: t.home.promise1Desc },
    { icon: CalendarCheck, title: t.home.promise2Title, desc: t.home.promise2Desc },
    { icon: BadgeCheck, title: t.home.promise3Title, desc: t.home.promise3Desc },
  ];

  return (
    <>
      <section id="top" className="world-hero">
        <WorldStage avoidRef={copyRef} />

        <div className="world-copy-wrap relative z-10 mx-auto flex h-full w-full max-w-[88rem] flex-col justify-end px-4 pb-28 pt-24 sm:px-6 lg:px-8 [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:justify-center [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:pb-20 [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:pt-32">
          <div ref={copyRef} className="world-copy">
            <p className="world-copy__brand">
              <span className="world-copy__dot" aria-hidden="true" />
              {t.common.brand}
            </p>
            <p className="mt-3 text-sm font-semibold text-night-accent">{t.home.heroEyebrow}</p>
            <KineticWords
              text={t.home.heroTitle}
              className={cn('mt-3 font-display font-bold text-white', displayHeroClass(locale))}
            />
            <p className={cn('mt-4 text-[0.95rem] text-night-text', bodyClass(locale))}>{t.home.heroSubtitle}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Magnetic>
                <Link to="/start-project" className="primary-pill">
                  {t.home.heroCtaPrimary}
                  <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              </Magnetic>
              <Link to="/contact" className="world-ghost-pill">
                {t.home.heroCtaSecondary}
              </Link>
            </div>
            {/* The panel's foot: how to use the scene, and the way on down the
                page — part of the panel, not a control floating in the sky. */}
            <div className="world-copy__foot">
              <p className="world-copy__hint">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                {t.home.world.hint}
              </p>
              <a href="#services" className="world-cue">
                {t.home.scrollCue}
                <span className="world-cue__ring" aria-hidden="true">
                  <ChevronDown className="size-4" />
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* The three commitments, riding up over the stage's lower edge. */}
      <div className="relative z-10 mx-auto -mt-14 w-full max-w-[88rem] px-4 sm:px-6 lg:px-8">
        <AnimatedSection>
          <h2 className="sr-only">{t.home.processEyebrow}</h2>
          <ol className="world-promises">
            {promises.map((promise, i) => (
              <li key={promise.title} className="flex gap-4">
                <span className="world-promises__icon">
                  <promise.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs tabular-nums text-text-muted">{digits(i + 1)}</p>
                  <h3 className="mt-0.5 text-base font-bold text-text-primary">{promise.title}</h3>
                  <p className={cn('mt-1 text-sm text-text-secondary', bodyClass(locale))}>{promise.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </AnimatedSection>
      </div>
    </>
  );
}
