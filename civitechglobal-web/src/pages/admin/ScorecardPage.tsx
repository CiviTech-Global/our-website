import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLocale } from '@/i18n/LocaleProvider';
import { LOCALE_TAGS } from '@/i18n/locales';
import { useDocumentTitle } from '@/lib/documentTitle';
import { count } from '@/lib/planFormat';
import { formatMoney } from '@/lib/marketplace';
import { useScorecard } from '@/api/scorecard';
import { REVENUE_STREAMS } from '@/api/revenue';
import { PageHeader } from '@/components/app/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, CardTitle } from '@/components/ui/Card';
import { Spinner } from '@/components/ui/Spinner';

/**
 * Staff: the weekly scorecard (W8) — the one screen the Monday review runs
 * from. The frozen snapshot when the worker has taken one, a live computation
 * otherwise, with a badge saying which; a null leaf is an honest "—", never a
 * fake zero.
 */

/** Any date inside a week → YYYY-MM-DD, `delta` weeks away. */
function shiftWeek(iso: string, delta: number): string {
  const at = new Date(iso);
  at.setUTCDate(at.getUTCDate() + delta * 7);
  return at.toISOString().slice(0, 10);
}

/** YYYY-MM-DD for a weekStart instant, for the snapshot chips. */
const day = (iso: string) => iso.slice(0, 10);

export default function ScorecardPage() {
  const { t, locale } = useLocale();
  const s = t.scorecard;
  useDocumentTitle(s.title);
  const [week, setWeek] = useState<string | undefined>(undefined);
  // The clock, read once at mount, for the "is this the current week" check
  // below: render stays pure, and a scorecard left open across midnight is
  // refreshed by its own refetch long before the boundary matters.
  const [mountedAt] = useState(() => Date.now());
  const { data, isLoading, isError } = useScorecard(week);

  if (isLoading && !data) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label={t.common.loading} />
      </div>
    );
  }

  if (isError || !data) {
    return <Card className="border-status-error-border text-body text-app-text-3">{s.loadError}</Card>;
  }

  const n = data.numbers;
  // The week on screen contains today whenever its end is still ahead — the
  // only week "next" has nowhere to go from.
  const isCurrentWeek = new Date(data.week.end).getTime() > mountedAt;

  const num = (value: number | null) => (value === null ? '—' : count(value, locale));
  const money = (value: string | null) => {
    const formatted = formatMoney(value, locale);
    return formatted === null ? '—' : `${formatted} ${t.revenue.irt}`;
  };
  const percent = (rate: number | null) =>
    rate === null
      ? '—'
      : new Intl.NumberFormat(LOCALE_TAGS[locale], { style: 'percent', maximumFractionDigits: 1 }).format(rate);
  const hours = (value: number | null) =>
    value === null
      ? '—'
      : `${new Intl.NumberFormat(LOCALE_TAGS[locale], { maximumFractionDigits: 1 }).format(value)} ${t.analytics.hoursSuffix}`;

  const pipeline = n.software.pipelineValueIrt;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={s.title}
        description={s.subtitle}
        className="mb-0"
        titleAdornment={
          <Badge variant={data.source === 'snapshot' ? 'success' : 'info'}>
            {data.source === 'snapshot' ? s.snapshotBadge : s.liveBadge}
          </Badge>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setWeek(shiftWeek(data.week.start, -1))}>
              <ChevronRight className="size-4 rtl:rotate-180" aria-hidden="true" />
              {s.prevWeek}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={isCurrentWeek}
              onClick={() => setWeek(shiftWeek(data.week.start, 1))}
            >
              {s.nextWeek}
              <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
            </Button>
          </div>
        }
      />

      {/* The stored weeks, so a past review is one click away rather than a
          date to be remembered. */}
      {data.snapshots.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-label text-app-text-4">{s.storedWeeks}:</span>
          {[...data.snapshots]
            .sort((a, b) => (a.weekStart < b.weekStart ? 1 : -1))
            .map((snap) => {
              const value = day(snap.weekStart);
              const active = day(data.week.start) === value;
              return (
                <Button
                  key={snap.weekStart}
                  variant={active ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => setWeek(value)}
                >
                  {value}
                </Button>
              );
            })}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Section title={s.secBusinesses}>
          <Row label={s.businessesNew} value={num(n.businesses.newThisWeek)} />
          <Row label={s.businessesPending} value={num(n.businesses.pendingReview)} />
          <Row label={s.businessesApproved} value={num(n.businesses.approvedThisWeek)} />
          <Row label={s.businessesActive} value={num(n.businesses.activeThisWeek)} />
          <Row label={s.medianReviewHours} value={hours(n.businesses.medianReviewTurnaroundHours)} />
        </Section>

        <Section title={s.secCrossSell}>
          <Row label={s.crossInsurance} value={num(n.crossSell.insurance)} />
          <Row label={s.crossProjects} value={num(n.crossSell.projects)} />
          <Row label={s.crossConsultations} value={num(n.crossSell.consultations)} />
        </Section>

        <Section title={s.secUsers}>
          <Row label={s.usersNew} value={num(n.users.newThisWeek)} />
          <Row label={s.usersJobApplications} value={num(n.users.jobApplications)} />
          <Row label={s.usersBids} value={num(n.users.bids)} />
        </Section>

        <Section title={s.secInsurance}>
          <Row label={s.insuranceNew} value={num(n.insurance.newRequests)} />
          <Row label={s.insuranceQuoted} value={num(n.insurance.quoted)} />
          <Row label={s.insuranceWon} value={num(n.insurance.won)} />
          <Row label={s.insuranceLost} value={num(n.insurance.lost)} />
          <Row label={s.insuranceCloseRate} value={percent(n.insurance.closeRate)} />
          <Row label={s.insuranceCommission} value={money(n.insurance.commissionIrt)} />
          <Row label={s.insuranceRenewals} value={num(n.insurance.renewalsDueNext30Days)} />
        </Section>

        <Section title={s.secSoftware}>
          <Row label={s.softwareNew} value={num(n.software.newRequests)} />
          <Row label={s.softwareProposals} value={num(n.software.proposalsSent)} />
          <Row
            label={s.pipelineLabel}
            value={
              pipeline === null
                ? '—'
                : [money(pipeline.min), money(pipeline.likely), money(pipeline.max)].join(' / ')
            }
          />
        </Section>

        <Section title={s.secMoney}>
          {REVENUE_STREAMS.map((stream) => (
            <Row key={stream} label={t.revenue.streams[stream]} value={money(n.money.revenueByStreamIrt[stream])} />
          ))}
          <Row label={s.totalRevenue} value={money(n.money.totalRevenueIrt)} strong />
          <Row label={s.revenuePerBusiness} value={money(n.money.revenuePerActiveBusinessIrt)} />
        </Section>

        <Section title={s.secService}>
          <Row label={s.ticketsOpened} value={num(n.service.ticketsOpened)} />
          <Row label={s.slaBreached} value={num(n.service.slaBreached)} />
        </Section>

        <Section title={s.secPlans}>
          <Row label={s.activeSubscriptions} value={num(n.plans.activeSubscriptions)} />
          {Object.entries(n.plans.quotaEventsByFeature).length === 0 ? (
            <Row label={s.quotaEvents} value={num(0)} />
          ) : (
            Object.entries(n.plans.quotaEventsByFeature).map(([feature, hits]) => (
              <Row key={feature} label={`${s.quotaEvents} — ${feature}`} value={num(hits)} />
            ))
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">{children}</dl>
    </Card>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className={`whitespace-nowrap text-sm ${strong ? 'font-bold text-text-primary' : 'text-text-primary'}`}>
        {value}
      </dd>
    </div>
  );
}
