import { ChevronDown } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { displayHeadingClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * The FAQ: the six objections every prospective client raises, as native
 * <details>/<summary> accordions. The heading sits in the start column and
 * stays in view while the questions scroll past it on desktop. No JavaScript
 * for the disclosure: the keyboard behaviour and the semantics come from the
 * platform, so the section works in the prerendered HTML too. The same copy
 * feeds the FAQPage JSON-LD on the home route (see HomePage).
 */
export function HomeFaq() {
  const { t, locale } = useLocale();
  return (
    <section id="faq" className="scroll-mt-24 py-16 lg:py-24">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
        <AnimatedSection className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow">{t.home.faqEyebrow}</p>
          <h2 className={cn('mt-3 font-display text-text-primary', displayHeadingClass(locale))}>
            {t.home.faqTitle}
          </h2>
        </AnimatedSection>

        <div className="space-y-3">
          {t.home.faq.map((item, i) => (
            <AnimatedSection key={item.q} delay={i * 0.05}>
              <details className="faq-item group rounded-2xl border border-border-default bg-surface-50 shadow-soft">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-sm font-bold text-text-primary [&::-webkit-details-marker]:hidden sm:text-base">
                  {item.q}
                  <ChevronDown
                    className="size-5 shrink-0 text-brand-green-600 transition-transform group-open:rotate-180 dark:text-brand-green-300"
                    aria-hidden="true"
                  />
                </summary>
                <p className="faq-answer px-5 pb-5 text-sm leading-7 text-text-secondary">{item.a}</p>
              </details>
            </AnimatedSection>
          ))}
        </div>
      </div>
    </section>
  );
}
