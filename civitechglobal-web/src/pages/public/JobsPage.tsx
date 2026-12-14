import { Link } from 'react-router';
import { Briefcase, MapPin, Star } from 'lucide-react';
import { usePublicJobs, type JobBoardSort } from '@/api/marketplace';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { formatDate, toLatinDigits } from '@/i18n/utils';
import { formatRange } from '@/lib/marketplace';
import { IRAN_PROVINCES, displayProvince, provinceLabel } from '@/lib/iranProvinces';
import { useListControls } from '@/lib/useListControls';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListToolbar } from '@/components/ui/ListToolbar';
import { Input } from '@/components/ui/Input';
import { ListPager } from '@/components/ui/ListPager';
import { Select } from '@/components/ui/Select';
import { Spinner } from '@/components/ui/Spinner';
import { RatingStars } from '@/components/marketplace/RatingStars';
import { VerifiedBadge } from '@/components/marketplace/VerifiedBadge';
import type { JobEmploymentType, JobWorkArrangement } from '@/types/marketplace';

const PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 40, 60];

const EMPLOYMENT: JobEmploymentType[] = [
  'FULL_TIME',
  'PART_TIME',
  'CONTRACT',
  'INTERNSHIP',
  'FREELANCE',
];
const ARRANGEMENT: JobWorkArrangement[] = ['ONSITE', 'HYBRID', 'REMOTE'];

/**
 * The public job board.
 *
 * Everything here has been through moderation, which is the whole reason it is
 * worth reading — so the page does not need to warn about anything. Authors
 * who chose a username show a profile card; the rest stay anonymous by design.
 */
export default function JobsPage() {
  const { t, locale } = useLocale();
  useDocumentTitle(t.market.jobsTitle, { description: t.seo.jobs });

  // Rows by default, unlike the book market: a job has no cover to recognise
  // it by, and the row carries the pay, the place and the arrangement at once
  // — which is what somebody scanning a board is comparing.
  const controls = useListControls({
    defaultView: 'table',
    defaultSort: 'newest',
    pageSize: PAGE_SIZE,
    pageSizeOptions: PAGE_SIZES,
    filters: {
      province: '',
      employmentType: '',
      workArrangement: '',
      category: '',
      skills: '',
      salaryMin: '',
      salaryMax: '',
    },
    typedFilters: ['category', 'skills', 'salaryMin', 'salaryMax'],
  });

  // Money crosses as a plain digit string; anything else the user typed
  // (grouping separators, words) is stripped, and an empty box means "no bound".
  const digitsOnly = (value: string) => toLatinDigits(value).replace(/[^0-9]/g, '');
  const skillsList = controls.filters.skills
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);

  const { data, isLoading } = usePublicJobs({
    page: controls.page,
    pageSize: controls.pageSize,
    search: controls.search || undefined,
    province: controls.filters.province || undefined,
    employmentType: controls.filters.employmentType || undefined,
    workArrangement: controls.filters.workArrangement || undefined,
    category: controls.filters.category.trim() || undefined,
    skills: skillsList.length > 0 ? skillsList : undefined,
    salaryMin: digitsOnly(controls.filters.salaryMin) || undefined,
    salaryMax: digitsOnly(controls.filters.salaryMax) || undefined,
    sort: controls.sort as JobBoardSort,
  });

  return (
    <div className="page-frame">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-text-primary">{t.market.jobsTitle}</h1>
        <p className="mt-2 text-text-secondary">{t.market.jobsSubtitle}</p>
      </header>

      <ListToolbar
        className="mb-6"
        controls={controls}
        searchPlaceholder={t.market.searchJobs}
        total={data?.total}
        isLoading={isLoading}
        views={['cards', 'table']}
        filters={
          <>
            <Select
              className="w-44"
              value={controls.filters.province}
              aria-label={t.market.province}
              onChange={(e) => controls.setFilter('province', e.target.value)}
            >
              <option value="">{t.jobs.allProvinces}</option>
              {IRAN_PROVINCES.map((province) => (
                <option key={province.slug} value={province.fa}>
                  {provinceLabel(province, locale)}
                </option>
              ))}
            </Select>
            <Select
              className="w-44"
              value={controls.filters.employmentType}
              aria-label={t.market.employmentType}
              onChange={(e) => controls.setFilter('employmentType', e.target.value)}
            >
              <option value="">{t.market.employmentType}</option>
              {EMPLOYMENT.map((value) => (
                <option key={value} value={value}>
                  {t.market[value]}
                </option>
              ))}
            </Select>
            <Select
              className="w-40"
              value={controls.filters.workArrangement}
              aria-label={t.market.workArrangement}
              onChange={(e) => controls.setFilter('workArrangement', e.target.value)}
            >
              <option value="">{t.market.workArrangement}</option>
              {ARRANGEMENT.map((value) => (
                <option key={value} value={value}>
                  {t.market[value]}
                </option>
              ))}
            </Select>
            <Select
              className="w-48"
              value={controls.sort}
              aria-label={t.market.sortLabel}
              onChange={(e) => controls.setSort(e.target.value)}
            >
              <option value="newest">{t.market.sortNewest}</option>
              <option value="salaryAsc">{t.market.sortSalaryAsc}</option>
              <option value="salaryDesc">{t.market.sortSalaryDesc}</option>
              <option value="closingSoon">{t.market.sortClosingSoon}</option>
            </Select>
          </>
        }
      />

      {/* The narrower filters sit in their own band: they are typed rather
          than picked, and mixing a free-text box into the row of dropdowns
          made the row read as five equal choices when it is not. */}
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-surface-200 p-3 sm:flex-row sm:flex-wrap sm:items-center dark:border-surface-300">
        <Input
          className="sm:w-44"
          value={controls.filterInput('category')}
          placeholder={t.market.category}
          aria-label={t.market.category}
          onChange={(e) => controls.setFilter('category', e.target.value)}
        />
        <Input
          className="sm:w-52"
          value={controls.filterInput('skills')}
          placeholder={t.market.skillsFilterPlaceholder}
          aria-label={t.market.skillsFilter}
          onChange={(e) => controls.setFilter('skills', e.target.value)}
        />
        <div className="flex items-center gap-2">
          <Input
            className="w-28"
            value={controls.filterInput('salaryMin')}
            inputMode="numeric"
            placeholder={t.market.minLabel}
            aria-label={`${t.market.salaryRange} — ${t.market.minLabel}`}
            onChange={(e) => controls.setFilter('salaryMin', e.target.value)}
          />
          <span className="text-sm text-text-muted">{t.market.to}</span>
          <Input
            className="w-28"
            value={controls.filterInput('salaryMax')}
            inputMode="numeric"
            placeholder={t.market.maxLabel}
            aria-label={`${t.market.salaryRange} — ${t.market.maxLabel}`}
            onChange={(e) => controls.setFilter('salaryMax', e.target.value)}
          />
        </div>
      </div>

      {isLoading && (
        <div className="flex justify-center py-16">
          <Spinner label={t.common.loading} />
        </div>
      )}

      {!isLoading && data?.items.length === 0 && (
        <EmptyState
          title={controls.activeCount > 0 ? t.list.noResults : t.market.noJobs}
          description={controls.activeCount > 0 ? t.list.noResultsBody : undefined}
        />
      )}

      <ul
        className={
          controls.view === 'cards'
            ? 'grid grid-cols-1 gap-3 md:grid-cols-2'
            : 'flex flex-col gap-3'
        }
      >
        {data?.items.map((job) => {
          const pay = job.salaryUndisclosed
            ? t.market.salaryUndisclosed
            : formatRange(job.salaryMin, job.salaryMax, locale, t);
          const where = [job.city, displayProvince(job.province, locale)].filter(Boolean).join('، ');

          return (
            <li key={job.id}>
              <Card className="transition hover:border-brand-green-600 dark:hover:border-brand-green-400">
                <div
                  className={
                    controls.view === 'cards'
                      ? 'flex flex-col gap-3'
                      : 'flex flex-wrap items-start justify-between gap-3'
                  }
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/jobs/${job.code}`}
                        className="text-lg font-semibold text-text-primary hover:underline"
                      >
                        {job.title}
                      </Link>
                      {job.featured && (
                        <Badge variant="warning">
                          <Star className="ms-0 size-3" aria-hidden />
                          {t.market.featuredBadge}
                        </Badge>
                      )}
                      {job.category && <Badge>{job.category}</Badge>}
                    </div>
                    {job.companyName && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-text-secondary">
                        <Briefcase className="size-3.5" aria-hidden="true" />
                        {job.companyName}
                      </p>
                    )}
                    {where && (
                      <p className="mt-0.5 flex items-center gap-1.5 text-sm text-text-muted">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {where}
                      </p>
                    )}
                    {job.authorProfile && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm">
                        <Link
                          to={`/profiles/${job.authorProfile.username}`}
                          className="font-medium text-brand-green-600 dark:text-brand-green-400 hover:underline"
                        >
                          @{job.authorProfile.username}
                        </Link>
                        {job.authorProfile.verified && <VerifiedBadge />}
                        <RatingStars
                          avg={job.authorProfile.ratingAvg}
                          count={job.authorProfile.ratingCount}
                        />
                      </div>
                    )}
                  </div>
                  <div
                    className={
                      controls.view === 'cards'
                        ? 'flex flex-wrap items-center gap-2'
                        : 'flex flex-col items-end gap-2'
                    }
                  >
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Badge variant="info">{t.market[job.employmentType]}</Badge>
                      <Badge>{t.market[job.workArrangement]}</Badge>
                    </div>
                    {pay && <p className="text-sm font-medium text-text-primary">{pay}</p>}
                    {job.publishedAt && (
                      <p className="text-xs text-text-muted">
                        {t.market.postedOn} {formatDate(job.publishedAt, locale)}
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>

      {data && (
        <ListPager
          className="mt-6"
          page={controls.page}
          pageSize={controls.pageSize}
          total={data.total}
          totalPages={data.totalPages}
          onPageChange={controls.setPage}
          pageSizeOptions={controls.pageSizeOptions}
          onPageSizeChange={controls.setPageSize}
        />
      )}
    </div>
  );
}
