import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { PhoneCall, Search, Zap } from 'lucide-react';
import { useInsuranceCatalog } from '@/api/insurance';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { ClipPathTabs } from '@/components/ui/ClipPathTabs';
import { GlowCard } from '@/components/ui/GlowCard';
import { Input } from '@/components/ui/Input';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import type { CategoryWithProducts } from '@/types/insurance';

function matches(query: string, ...haystack: string[]): boolean {
  if (!query.trim()) return true;
  const needle = query.trim().toLowerCase();
  return haystack.some((value) => value.toLowerCase().includes(needle));
}

export default function InsurancePage() {
  const { t, locale } = useLocale();
  useDocumentTitle(t.nav.insurance, { description: t.seo.insurance });
  const { data: catalog, isLoading, isError } = useInsuranceCatalog();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string | null>(null);

  const filtered = useMemo<CategoryWithProducts[]>(() => {
    if (!catalog) return [];
    return catalog
      .filter((category) => !activeCategory || category.slug === activeCategory)
      .map((category) => ({
        ...category,
        products: category.products.filter((product) =>
          matches(query, product.title, product.titleEn, product.summary, product.summaryEn),
        ),
      }))
      .filter((category) => category.products.length > 0);
  }, [catalog, query, activeCategory]);

  const totalShown = filtered.reduce((n, c) => n + c.products.length, 0);

  return (
    <div className="page-frame">
      <AnimatedSection className="mb-8 text-center sm:mb-10">
        <h1 className="text-3xl font-bold text-text-primary sm:text-4xl">{t.insurance.title}</h1>
        <p className="mx-auto mt-3 max-w-2xl text-text-secondary">{t.insurance.subtitle}</p>
      </AnimatedSection>

      <AnimatedSection className="mb-8">
        <div className="relative mx-auto max-w-md">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.insurance.searchPlaceholder}
            aria-label={t.insurance.searchPlaceholder}
            className="ps-10"
          />
        </div>
      </AnimatedSection>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner size={32} label={t.common.loading} />
        </div>
      )}

      {isError && <EmptyState title={t.common.error} description={t.insurance.catalogError} />}

      {catalog && (
        <MotionConfig reducedMotion="user">
          <AnimatedSection className="mb-8">
            {/* The duplicate-layer clip-path switcher for categories; this
                page itself is wrapped in MotionConfig reducedMotion="user"
                below for the list's layout animation. */}
            <ClipPathTabs
              label={t.insurance.title}
              value={activeCategory ?? 'all'}
              onChange={(id) => setActiveCategory(id === 'all' ? null : id)}
              tabs={[
                { id: 'all', label: t.common.all },
                ...catalog.map((category) => ({
                  id: category.slug,
                  label: `${category.emoji} ${locale === 'fa' ? category.title : category.titleEn}`,
                })),
              ]}
            />
          </AnimatedSection>

          {totalShown === 0 && (
            <EmptyState title={t.common.noResults} description={t.insurance.noMatches} />
          )}

          {/* Filtering re-lays the grid: siblings spring to their new
              places, leavers fade, arrivals settle — `popLayout` so removal
              doesn't wait for the mover. */}
          <AnimatePresence mode="popLayout">
            {filtered.map((category, categoryIndex) => (
              <motion.section
                key={category.slug}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.2, 0, 0.38, 0.9] }}
                className="mb-12"
              >
                <AnimatedSection className="mb-5" delay={categoryIndex * 0.04}>
                  <h2 className="text-xl font-semibold text-text-primary sm:text-2xl">
                    <span aria-hidden="true">{category.emoji} </span>
                    {locale === 'fa' ? category.title : category.titleEn}
                  </h2>
                </AnimatedSection>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {category.products.map((product, i) => (
                    <motion.div key={product.slug} layout>
                      <AnimatedSection delay={i * 0.04}>
                        <Link to={`/insurance/${product.slug}`} className="block h-full">
                          <GlowCard glow="green" className="flex h-full flex-col">
                            <div className="mb-3 flex items-start justify-between gap-2">
                              <h3 className="text-base font-semibold text-text-primary">
                                {locale === 'fa' ? product.title : product.titleEn}
                              </h3>
                              {product.audience === 'CORPORATE' && (
                                <Badge variant="default">{t.insurance.corporate}</Badge>
                              )}
                            </div>

                            <p className="mb-4 flex-1 text-sm text-text-secondary">
                              {locale === 'fa' ? product.summary : product.summaryEn}
                            </p>

                            {/* The distinction that actually changes what happens
                                next: fill a form and we route it, or tell us the
                                outline and a specialist prices it on a call. */}
                            <span className="inline-flex items-center gap-1.5 text-xs text-text-muted">
                              {product.intakeMode === 'SELF_SERVE' ? (
                                <>
                                  <Zap className="size-3.5 text-brand-green-600 dark:text-brand-green-400" aria-hidden="true" />
                                  {t.insurance.selfServeBadge}
                                </>
                              ) : (
                                <>
                                  <PhoneCall className="size-3.5 text-brand-amber-500" aria-hidden="true" />
                                  {t.insurance.callbackBadge}
                                </>
                              )}
                            </span>
                          </GlowCard>
                        </Link>
                      </AnimatedSection>
                      </motion.div>
                    ))}
                  </div>
                </motion.section>
              ))}
            </AnimatePresence>
        </MotionConfig>
      )}
    </div>
  );
}

