import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight, Briefcase, FolderKanban, ShieldCheck, Store } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { CANONICAL_ORIGIN, SITE_NAME, useDocumentTitle } from '@/lib/documentTitle';
import { faqPageSchema, organizationSchema, websiteSchema } from '@/lib/structuredData';
import { LOCALE_TAGS } from '@/i18n/locales';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { SpotlightCard } from '@/components/ui/SpotlightCard';
import { SectionHead } from '@/components/ui/SectionHead';
import { BandCta } from '@/components/marketing/BandCta';
import { cn } from '@/lib/utils';
import { WorldHero } from '@/components/world/WorldHero';
import { HomeSectionRail } from '@/components/home/HomeSectionRail';
import { TrustBar } from '@/components/home/TrustBar';
import { IndustryMarquee } from '@/components/home/IndustryMarquee';
import { PainPointReveal } from '@/components/home/PainPointReveal';
import { ServicesBento } from '@/components/home/ServicesBento';
import { HomeFaq } from '@/components/home/HomeFaq';
import { SelectedWork } from '@/components/home/SelectedWork';
import { ProcessTimeline } from '@/components/home/ProcessTimeline';

/**
 * The home page, rebuilt from zero on the Phenomenon branch. The order is the
 * conversion spine: hero → proof → industries → problem → services → work →
 * process → packages → FAQ → ecosystem → closing band. The sticky side rail
 * follows the reader through the in-page sections; the navbar above it only
 * links to other pages.
 *
 * The page has one performance: the 3D logo in the hero. Everything below it
 * is quiet on purpose, so the one moment of motion reads as deliberate.
 */
export default function HomePage() {
  const { t, locale } = useLocale();
  const siteName = locale === 'fa' ? SITE_NAME.fa : SITE_NAME.en;

  // The organisation's verified profiles. Search engines use these to tie the
  // site to its social presence and build the knowledge panel; each one is
  // set in the deployment environment, and only present links are claimed.
  const socialProfiles = [
    import.meta.env.VITE_SOCIAL_INSTAGRAM,
    import.meta.env.VITE_SOCIAL_LINKEDIN,
    import.meta.env.VITE_SOCIAL_GITHUB,
    import.meta.env.VITE_SOCIAL_X,
  ].filter((url): url is string => typeof url === 'string' && url.length > 0);

  // The FAQ section's questions, stated for rich results. The schema is built
  // from the same copy the section renders, so the markup can never claim
  // more than the page shows.
  const faqSchema = faqPageSchema(
    t.home.faq.map((item) => ({ question: item.q, answer: item.a })),
    LOCALE_TAGS[locale]
  );

  // The tab and the search result lead with what the company does, not only
  // its name: nobody searches for the name before they know it.
  useDocumentTitle(t.home.seoTitle, {
    description: t.seo.home,
    // Stated once, on the one page that is unambiguously about the company
    // rather than about something it published. Repeating an Organization
    // block on every page does not strengthen it.
    jsonLd: [
      organizationSchema({
        name: siteName,
        legalName: t.common.legalName,
        description: t.seo.home,
        origin: CANONICAL_ORIGIN,
        logo: '/favicon.png',
        sameAs: socialProfiles,
      }),
      websiteSchema({ name: siteName, origin: CANONICAL_ORIGIN, locale: LOCALE_TAGS[locale] }),
      ...(faqSchema ? [faqSchema] : []),
    ],
  });

  return (
    <>
      <HomeSectionRail />
      <WorldHero />
      <div className="page-frame">
        <TrustBar />
        <IndustryMarquee />
        <PainPointReveal />
        <ServicesBento />
        <SelectedWork />
        <ProcessTimeline />
        <Packages />
        <HomeFaq />
        <Ecosystem />
        {/* The page closer: the free-consult offer restated on the deep indigo
            band, so the page ends with one decisive ask. */}
        <BandCta
          eyebrow={t.home.consultEyebrow}
          title={t.home.finalCtaTitle}
          body={t.home.finalCtaBody}
          primaryLabel={t.home.finalCtaPrimary}
          primaryTo="/start-project"
          secondaryLabel={t.home.consultCta}
          secondaryTo="/contact"
        />
      </div>
    </>
  );
}

/**
 * The three fixed-price paths. Each card is a price-free promise with its
 * timeline, and links to the intake form with its package preselected. The
 * middle path is the recommended one, so it alone gets the filled button and
 * the badge.
 */
function Packages() {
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

/**
 * The ecosystem: the four doors beyond the studio, as quiet tiles. Secondary
 * on purpose; the studio's narrative is the spine above.
 */
function Ecosystem() {
  const { t, locale } = useLocale();
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;
  // Each vertical gets its own brand accent for the pointer light: the
  // market in deep Biscay, insurance in Luminous Blue, jobs in saffron,
  // freelance in anar. The deep steps are used because an icon has to clear
  // 3:1 against the glass tile in both themes.
  const tiles = [
    { icon: Store, title: t.nav.localMarket, to: '/marketplace', accent: 'var(--color-brand-green-600)' },
    { icon: ShieldCheck, title: t.nav.insurance, to: '/insurance', accent: 'var(--color-brand-lapis-400)' },
    { icon: Briefcase, title: t.nav.jobs, to: '/jobs', accent: 'var(--color-brand-amber-700)' },
    { icon: FolderKanban, title: t.nav.freelance, to: '/projects', accent: 'var(--color-brand-red-600)' },
  ];
  return (
    <section className="py-16 lg:py-24">
      <SectionHead eyebrow={t.home.ecosystemEyebrow} title={t.home.ecosystemTitle} subtitle={t.home.ecosystemBody} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((tile, i) => (
          <AnimatedSection key={tile.to} delay={i * 0.05}>
            <SpotlightCard
              color={tile.accent}
              className="aura-card aura-lift flex h-full flex-col items-center gap-3 px-4 py-8 text-center"
            >
              <Link to={tile.to} className="group flex flex-col items-center gap-3">
                <span className="aura-tile" style={{ '--tile': tile.accent, '--tile-dark': tile.accent } as CSSProperties}>
                  <tile.icon aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-text-primary">{tile.title}</span>
                <ArrowIcon
                  className="size-4 transition-transform duration-(--dur-feedback) group-hover:-translate-x-1 rtl:-scale-x-100 rtl:group-hover:translate-x-1"
                  style={{ color: tile.accent }}
                  aria-hidden="true"
                />
              </Link>
            </SpotlightCard>
          </AnimatedSection>
        ))}
      </div>
    </section>
  );
}
