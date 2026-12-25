import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { NeedForm } from './NeedForm';

/** How the studio's pages end: the same first step the home page opens with. */
export function NeedBand() {
  const { t } = useLocale();
  return (
    <AnimatedSection className="py-12">
      <section className="grid items-center gap-8 rounded-[var(--radius-feature)] lit-panel bg-band px-6 py-12 text-band-fg sm:px-12 lg:grid-cols-2 lg:gap-14 lg:py-16">
        <div>
          <h2 className="text-3xl font-extrabold text-white sm:text-4xl">{t.studio.closeTitle}</h2>
          <p className="mt-4 leading-loose">{t.studio.closeBody}</p>
        </div>
        <NeedForm />
      </section>
    </AnimatedSection>
  );
}
