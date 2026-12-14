import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';

/**
 * How we work: four stages as four floating cards on one track. On desktop a
 * dashed hairline runs behind the row through each card's number tile; on
 * small screens the cards stack. Pure CSS layout, so the order and the copy
 * are the same in the prerendered HTML and under reduced motion.
 */
export function ProcessTimeline() {
  const { t, locale } = useLocale();
  const digits = (n: number) => (locale === 'fa' ? toPersianDigits(n) : `0${n}`);
  const steps = [
    { title: t.home.step1Title, desc: t.home.step1Desc },
    { title: t.home.step2Title, desc: t.home.step2Desc },
    { title: t.home.step3Title, desc: t.home.step3Desc },
    { title: t.home.step4Title, desc: t.home.step4Desc },
  ];

  return (
    <section id="process" className="scroll-mt-24 py-16 lg:py-24">
      <SectionHead eyebrow={t.home.processEyebrow} title={t.home.processTitle} subtitle={t.home.processSubtitle} />

      <ol className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <span
          aria-hidden="true"
          className="absolute inset-x-[12%] top-[3.1rem] hidden border-t border-dashed border-border-strong lg:block"
        />
        {steps.map((step, i) => (
          <li key={step.title} className="relative">
            <AnimatedSection delay={i * 0.06} className="h-full">
              <div className="aura-card flex h-full flex-col items-center px-6 pb-7 pt-6 text-center">
                <span className="aura-tile font-display text-base font-bold tabular-nums">{digits(i + 1)}</span>
                <h3 className="mt-5 text-lg font-semibold text-text-primary">{step.title}</h3>
                <p className="mt-2 text-sm leading-7 text-text-secondary">{step.desc}</p>
              </div>
            </AnimatedSection>
          </li>
        ))}
      </ol>
    </section>
  );
}
