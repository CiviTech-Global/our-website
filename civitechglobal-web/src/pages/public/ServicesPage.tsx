import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { useLocale } from '@/i18n/LocaleProvider';
import { localeHref } from '@/i18n/localePath';
import { CANONICAL_ORIGIN, useDocumentTitle } from '@/lib/documentTitle';
import { breadcrumbSchema } from '@/lib/structuredData';
import { PageHeroStage } from '@/components/ui/PageHeroStage';
import { HowWeWork } from '@/components/studio/HowWeWork';
import { NeedBand } from '@/components/studio/NeedBand';
import { WhatWeBuild } from '@/components/studio/WhatWeBuild';

/** What we build, how a project runs, and the first step. */
export default function ServicesPage() {
  const { t, locale } = useLocale();
  // The tab and the search result name the service, not just the section.
  useDocumentTitle(t.services.seoTitle, {
    description: t.seo.services,
    jsonLd: CANONICAL_ORIGIN
      ? breadcrumbSchema(CANONICAL_ORIGIN, [
          { name: t.nav.home, path: localeHref(locale, '/') },
          { name: t.services.title, path: localeHref(locale, '/services') },
        ])
      : undefined,
  });
  const ArrowIcon = locale === 'fa' ? ArrowLeft : ArrowRight;

  return (
    <div className="page-frame !pt-0">
      {/* Page head: the unified Noor stage every core page shares. */}
      <div className="-mx-4 mt-0 sm:-mx-6 lg:-mx-8">
        <PageHeroStage
          className="rounded-none border-0"
          align="center"
          eyebrow={t.home.servicesEyebrow}
          title={t.services.title}
          subtitle={t.services.subtitle}
          actions={
            <Link to="/start-project" className="primary-pill">
              {t.nav.startProject}
              <ArrowIcon className="size-4" aria-hidden="true" />
            </Link>
          }
        />
      </div>

      <WhatWeBuild />

      <HowWeWork />
      <NeedBand />
    </div>
  );
}
