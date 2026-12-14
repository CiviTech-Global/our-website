import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SectionHead } from '@/components/ui/SectionHead';

/**
 * The three engagement tiers: fixed-scope packages with the scope and price
 * settled up front. The middle path is the recommended one: the filled
 * featured card and the badge, so the eye lands on it first. Shared by the
 * home page and the pricing page so the offer never drifts between them.
 * Each card deep-links to the intake form with its package preselected.
 */
export function EngagementTiers() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  const packages = [
    { slug: 'shop-website', title: t.home.pkg1Title, desc: t.home.pkg1Desc, meta: t.home.pkg1Meta },
    { slug: 'ordering-inventory', title: t.home.pkg2Title, desc: t.home.pkg2Desc, meta: t.home.pkg2Meta },
    { slug: 'custom-integration', title: t.home.pkg3Title, desc: t.home.pkg3Desc, meta: t.home.pkg3Meta },
  ];

  return (
    <section id="packages" className="scroll-mt-24 py-16 lg:py-24">
      <SectionHead eyebrow={t.home.packagesEyebrow} title={t.home.packagesTitle} subtitle={t.home.packagesSubtitle} />

      <div className="grid gap-6 lg:grid-cols-3">
        {packages.map((pkg, i) => {
          const featured = i === 1;
          return (
            <AnimatedSection key={pkg.slug} delay={i * 0.06} className="h-full">
              <article
                className={cn('aura-card relative flex h-full flex-col p-7 sm:p-8', featured && 'aura-featured')}
              >
                {featured && (
                  <span className="bagh-chip absolute -top-3 start-7 text-xs">{t.home.pkgPopular}</span>
                )}
                <p className={cn('text-sm font-semibold', featured ? 'text-white/85 dark:text-accent-text' : 'text-brand-lapis-600 dark:text-accent-text')}>
                  {pkg.meta}
                </p>
                <h3 className={cn('mt-3 font-display text-2xl font-semibold', featured ? 'text-white dark:text-text-primary' : 'text-text-primary')}>
                  {pkg.title}
                </h3>
                <p className={cn('mt-3 flex-1 text-sm leading-7', featured ? 'text-white/85 dark:text-text-secondary' : 'text-text-secondary')}>
                  {pkg.desc}
                </p>
                <Link
                  to={`/start-project?package=${pkg.slug}`}
                  className={cn(featured ? 'aura-invert-pill' : 'glass-pill', 'mt-7 justify-center')}
                >
                  {t.home.packagesCta}
                  <ArrowIcon className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                </Link>
              </article>
            </AnimatedSection>
          );
        })}
      </div>

      <p className="mx-auto mt-8 max-w-2xl text-center text-sm leading-7 text-text-muted">
        {t.home.packagesNote}
      </p>
    </section>
  );
}
