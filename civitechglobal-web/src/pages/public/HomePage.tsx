import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { usePublicProjects } from '@/api/showcase';
import { useLocale } from '@/i18n/LocaleProvider';
import { CANONICAL_ORIGIN, SITE_NAME, useDocumentTitle } from '@/lib/documentTitle';
import { faqPageSchema, organizationSchema, websiteSchema } from '@/lib/structuredData';
import { LOCALE_TAGS } from '@/i18n/locales';
import { SectionHead } from '@/components/ui/SectionHead';
import { WorldHero } from '@/components/world/WorldHero';
import { HomeFaq } from '@/components/home/HomeFaq';
import { HowWeWork } from '@/components/studio/HowWeWork';
import { NeedBand } from '@/components/studio/NeedBand';
import { Payback } from '@/components/studio/Payback';
import { Trades } from '@/components/studio/Trades';
import { WhatWeBuild } from '@/components/studio/WhatWeBuild';
import { WorkCard } from '@/components/studio/WorkCard';

/** The four questions asked before a first call: price, ownership, time, after launch. */
const FAQ_SHOWN = [1, 2, 0, 4];

/**
 * The home page. It sells one thing, software made for the reader's business,
 * and asks for one thing, a sentence about what they want built.
 *
 * The order answers what a visitor asks: do you make my kind of thing, for
 * people like me, what is it worth, have you done it before, how does it go, and
 * what do I do now. The
 * platform's other sections live in the menu and the footer.
 */
export default function HomePage() {
  const { t, locale } = useLocale();
  const siteName = locale === 'fa' ? SITE_NAME.fa : SITE_NAME.en;
  const faq = FAQ_SHOWN.flatMap((index) => t.home.faq[index] ?? []);

  // Real profile links only: `sameAs` is how a search engine connects this
  // site to its social presence and build the knowledge panel; each one is
  // set in the deployment environment, and only present links are claimed.
  const socialProfiles = [
    import.meta.env.VITE_SOCIAL_INSTAGRAM,
    import.meta.env.VITE_SOCIAL_LINKEDIN,
    import.meta.env.VITE_SOCIAL_GITHUB,
    import.meta.env.VITE_SOCIAL_X,
  ].filter((url): url is string => typeof url === 'string' && url.length > 0);

  // Built from the same copy the section renders, so the markup can never
  // claim more than the page shows.
  const faqSchema = faqPageSchema(
    faq.map((item) => ({ question: item.q, answer: item.a })),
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
      <WorldHero />
      <div className="page-frame">
        <WhatWeBuild />
        <Trades />
        <Payback />
        <OurWork />
        <HowWeWork />
        <HomeFaq items={faq} />
        <NeedBand />
      </div>
    </>
  );
}

/** Three pieces from the collection. Nothing at all until there is something to show. */
function OurWork() {
  const { t } = useLocale();
  const projects = usePublicProjects('all').data ?? [];
  // Work with a picture first: this section is for looking at.
  const shown = [...projects].sort((a, b) => Number(Boolean(b.coverUrl)) - Number(Boolean(a.coverUrl))).slice(0, 3);
  if (shown.length === 0) return null;

  return (
    <section className="py-14 lg:py-20">
      <SectionHead title={t.studio.workTitle} subtitle={t.studio.workBody} />
      {/* On a phone the pieces sit on one shelf to swipe, not in a tall stack. */}
      <ul className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-8 sm:-mx-6 sm:px-6 md:mx-0 md:grid md:grid-cols-3 md:gap-6 md:overflow-visible md:p-0">
        {shown.map((project) => (
          <li key={project.id} className="w-[82%] shrink-0 snap-center sm:w-[60%] md:w-auto">
            <WorkCard project={project} />
          </li>
        ))}
      </ul>
      <Link to="/portfolio" className="glass-pill mx-auto mt-4 flex md:mt-10 w-fit">
        {t.studio.workCta}
        <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </Link>
    </section>
  );
}
