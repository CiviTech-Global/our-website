import { useLocale } from '@/i18n/LocaleProvider';
import { toPersianDigits } from '@/i18n/utils';
import { displayHeadingClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * How we work: four stages on one track. On desktop the track is a hairline
 * across the top of the four columns, each stage a numbered node on it; on
 * small screens the track becomes a vertical rule down the start edge. Pure
 * CSS layout, no scroll listener, so the order and the copy are the same in
 * the prerendered HTML and under reduced motion.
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
      <AnimatedSection className="mb-14 max-w-2xl">
        <p className="eyebrow">{t.home.processEyebrow}</p>
        <h2 className={cn('mt-3 font-display text-text-primary', displayHeadingClass(locale))}>
          {t.home.processTitle}
        </h2>
        <p className="mt-3 text-text-secondary">{t.home.processSubtitle}</p>
      </AnimatedSection>

      <ol className="relative grid gap-10 ps-12 lg:grid-cols-4 lg:gap-8 lg:ps-0">
        <span
          aria-hidden="true"
          className="absolute start-5 top-2 bottom-2 w-px bg-border-default lg:inset-x-0 lg:bottom-auto lg:top-7 lg:h-px lg:w-auto"
        />
        {steps.map((step, i) => (
          <li key={step.title} className="relative">
            <AnimatedSection delay={i * 0.06}>
              <span className="absolute -start-12 top-0 flex size-10 items-center justify-center rounded-full border border-brand-green-400 bg-surface-50 font-display text-sm font-bold tabular-nums text-brand-green-700 lg:static lg:mb-6 lg:size-14 lg:text-base dark:bg-surface-100 dark:text-brand-green-300">
                {digits(i + 1)}
              </span>
              <h3 className="text-lg font-bold text-text-primary">{step.title}</h3>
              <p className="mt-2 text-sm leading-7 text-text-secondary">{step.desc}</p>
            </AnimatedSection>
          </li>
        ))}
      </ol>
    </section>
  );
}
