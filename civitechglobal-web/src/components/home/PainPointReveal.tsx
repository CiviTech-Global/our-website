import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { bodyClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * The problem statement: one large line that names the buyer's frustration,
 * a plain paragraph that answers it, and one way onward — set on a halftone
 * panel so it reads as a pause between the proof and the services, not as
 * another card.
 */
export function PainPointReveal() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <section className="py-12 lg:py-16">
      <AnimatedSection>
        <div className="aura-dots rounded-[2.5rem] border border-border-subtle px-6 py-16 text-center sm:px-12 lg:py-20">
          <h2 className="section-title mx-auto">{t.home.painTitle}</h2>
          <p className={cn('mx-auto mt-6 max-w-2xl text-lg text-text-secondary', bodyClass(locale))}>
            {t.home.painBody}
          </p>
          <Link to="/services" className="glass-pill mt-8 !min-h-11 px-6 text-sm">
            {t.home.painCta}
            <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </div>
      </AnimatedSection>
    </section>
  );
}
