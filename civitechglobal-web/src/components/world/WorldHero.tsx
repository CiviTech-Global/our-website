import { useLocale } from '@/i18n/LocaleProvider';
import { displayHeroClass, bodyClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { NeedForm } from '@/components/studio/NeedForm';
import { WorldStage } from './WorldStage';

/**
 * The home hero: what the reader gets back, and the first step towards it.
 *
 * The night city stands behind as a picture; the only thing here to act on is
 * the field. The scene is a night scene in both themes, so the hero's type is
 * set light on its own.
 */
export function WorldHero() {
  const { t, locale } = useLocale();
  return (
    <section id="top" className="world-hero">
      <WorldStage />
      <div className="world-copy-wrap relative z-10 mx-auto flex h-full w-full max-w-[88rem] flex-col justify-end px-4 pb-8 pt-24 sm:px-6 lg:px-8 [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:justify-center [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:pb-10 [@media(min-width:768px)_and_(min-aspect-ratio:1/1)]:pt-28">
        <div className="world-copy">
          <p className="text-sm font-semibold text-night-accent">{t.studio.heroEyebrow}</p>
          <h1 className={cn('mt-3 font-display font-bold text-white', displayHeroClass(locale))}>{t.studio.heroTitle}</h1>
          <p className={cn('mt-4 text-base text-night-text', bodyClass(locale))}>{t.studio.heroBody}</p>
          <NeedForm className="mt-7" />
        </div>
      </div>
    </section>
  );
}
