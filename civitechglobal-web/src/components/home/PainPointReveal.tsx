import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { displayHeroClass, bodyClass } from '@/lib/i18nType';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';

/**
 * The problem statement: one display line that names the buyer's frustration,
 * a plain paragraph that answers it, and one link onward. It is set large and
 * centred on its own band so it reads as a pause between the proof and the
 * services, not as another card. Type metrics come from `i18nType`, so the
 * Persian and Latin renderings get their own leading and tracking.
 */
export function PainPointReveal() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <section className="py-16 lg:py-24">
      <AnimatedSection className="mx-auto max-w-4xl text-center">
        <span aria-hidden="true" className="mx-auto mb-8 block h-px w-20 bg-brand-green-400/70" />
        <h2 className={cn('font-display font-bold text-text-primary', displayHeroClass(locale))}>
          {t.home.painTitle}
        </h2>
        <p className={cn('mx-auto mt-6 max-w-2xl text-lg text-text-secondary', bodyClass(locale))}>
          {t.home.painBody}
        </p>
        <Link
          to="/services"
          className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-brand-green-700 underline-offset-4 hover:underline dark:text-brand-green-300"
        >
          {t.home.painCta}
          <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </AnimatedSection>
    </section>
  );
}
