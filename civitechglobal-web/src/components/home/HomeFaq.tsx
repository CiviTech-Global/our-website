import { ChevronDown } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';

/**
 * The FAQ: the objections every prospective client raises, as native
 * <details>/<summary> accordions. The heading sits in the start column and
 * stays in view while the questions scroll past it on desktop. No JavaScript
 * for the disclosure: the keyboard behaviour and the semantics come from the
 * platform, so the section works in the prerendered HTML too. The same copy
 * feeds the FAQPage JSON-LD on the home route (see HomePage).
 */
export function HomeFaq({ items }: { items: Array<{ q: string; a: string }> }) {
  const { t } = useLocale();
  return (
    <section id="faq" className="scroll-mt-24 py-16 lg:py-24">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
        <SectionHead
          align="start"
          title={t.home.faqTitle}
          className="mb-0 lg:sticky lg:top-28 lg:self-start"
        />

        <div className="space-y-3">
          {items.map((item, i) => (
            <AnimatedSection key={item.q} delay={i * 0.05}>
              <details className="faq-item aura-card group !rounded-2xl">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-sm font-bold text-text-primary [&::-webkit-details-marker]:hidden sm:text-base">
                  {item.q}
                  <ChevronDown
                    className="size-5 shrink-0 text-brand-lapis-600 transition-transform group-open:rotate-180 dark:text-accent-text"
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
