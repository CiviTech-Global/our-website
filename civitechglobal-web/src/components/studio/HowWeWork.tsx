import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';

/** The way a project runs: four verbs on one dashed track. */
export function HowWeWork() {
  const { t, locale } = useLocale();
  return (
    <section id="process" className="scroll-mt-24 py-14 lg:py-20">
      <SectionHead title={t.studio.howTitle} />
      <ol className="relative grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        <span aria-hidden="true" className="absolute inset-x-[12%] top-[3.1rem] hidden border-t border-dashed border-border-strong lg:block" />
        {t.studio.steps.map(([verb, line], i) => (
          <li key={verb} className="relative">
            <AnimatedSection delay={i * 0.08} className="h-full">
              <div className="aura-card flex h-full flex-col items-center px-4 pb-6 pt-6 text-center sm:px-6">
                <span className="aura-tile font-display text-base font-bold">{locale === 'fa' ? toPersianDigits(i + 1) : i + 1}</span>
                <h3 className="mt-4 text-xl font-extrabold text-text-primary">{verb}</h3>
                <p className="mt-1.5 text-sm leading-7 text-text-secondary">{line}</p>
              </div>
            </AnimatedSection>
          </li>
        ))}
      </ol>
    </section>
  );
}
