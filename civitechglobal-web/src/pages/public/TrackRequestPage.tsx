import { useState } from 'react';
import { PageTip } from '@/components/help/TipBox';
import { useSearchParams } from 'react-router';
import { PackageSearch, Search } from 'lucide-react';
import { useTracking } from '@/api/tracking';
import { useCancelConsultation } from '@/api/consult';
import { useToast } from '@/contexts/ToastContext';
import { apiMessage } from '@/lib/apiMessage';
import { ProposalView } from '@/components/project/ProposalView';
import { projectStatusBadgeVariant, projectStatusLabel } from '@/lib/projectStatus';
import { useLocale } from '@/i18n/LocaleProvider';
import { useDocumentTitle } from '@/lib/documentTitle';
import { formatDate } from '@/i18n/utils';
import { AnimatedSection } from '@/components/ui/AnimatedSection';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { Badge } from '@/components/ui/Badge';
import { Spinner } from '@/components/ui/Spinner';
import { EmptyState } from '@/components/ui/EmptyState';
import { leadStatusBadgeVariant, leadStatusLabel } from '@/lib/leadStatus';
import type { LeadStatus } from '@/types/requests';

export default function TrackRequestPage() {
  const { t, locale } = useLocale();
  useDocumentTitle(t.insurance.trackTitle);
  const [params, setParams] = useSearchParams();
  const [input, setInput] = useState(params.get('code') ?? '');

  const code = params.get('code') ?? undefined;
  // One request, whatever kind of code it is. The server resolves it across
  // all three intakes on a single connection; the browser used to fire one
  // request per intake and throw away the losers.
  const tracking = useTracking(code);
  const {
    result,
    insurance: data,
    project: projectData,
    resume: resumeData,
    consultation: consultationData,
  } = tracking;
  const { showToast } = useToast();
  const cancelConsultation = useCancelConsultation();
  const isFetching = tracking.isFetching;
  const isError = Boolean(code) && !isFetching && !result;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = input.trim().toUpperCase();
    // Kept in the URL so a tracking link can be bookmarked or shared with the
    // person the policy is actually for.
    setParams(trimmed ? { code: trimmed } : {});
  }

  return (
    <div className="page-frame page-frame-reading">
      <AnimatedSection className="mb-8 text-center">
        <PackageSearch className="mx-auto mb-3 size-10 text-brand-green-600 dark:text-brand-green-400" aria-hidden="true" />
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">{t.insurance.trackTitle}</h1>
        <p className="mx-auto mt-3 max-w-md text-text-secondary">{t.insurance.trackSubtitle}</p>
      </AnimatedSection>

      <AnimatedSection>
        <Card glass>
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <FormField label={t.insurance.trackingCode} htmlFor="tracking-code">
              <Input
                id="tracking-code"
                value={input}
                onChange={(e) => setInput(e.target.value.toUpperCase())}
                placeholder="XXXXXXXXXX"
                autoComplete="off"
                className="ltr text-start font-mono tracking-widest"
              />
            </FormField>
            <Button type="submit" isLoading={isFetching} className="w-full sm:w-fit">
              <Search className="size-4" />
              {t.insurance.trackButton}
            </Button>
          </form>
        </Card>
      </AnimatedSection>

      <PageTip guide="track" tip={0} className="mt-6" />

      {isFetching && (
        <div className="mt-8 flex justify-center">
          <Spinner size={28} label={t.common.loading} />
        </div>
      )}

      {projectData && !isFetching && (
        <AnimatedSection className="mt-8 flex flex-col gap-5">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">{t.insurance.trackingCode}</p>
                <p className="ltr font-mono text-base font-semibold tracking-widest text-text-primary">
                  {projectData.trackingCode}
                </p>
              </div>
              <Badge variant={projectStatusBadgeVariant(projectData.status)}>
                {projectStatusLabel(t, projectData.status)}
              </Badge>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-muted">{t.proposal.project}</dt>
                <dd className="mt-1 text-sm text-text-primary">{projectData.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.submittedAt}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {formatDate(projectData.submittedAt, locale)}
                </dd>
              </div>
            </dl>

            {!projectData.proposal && (
              <p className="mt-6 text-sm text-text-secondary">{t.proposal.notYet}</p>
            )}
          </Card>

          {projectData.proposal && (
            <ProposalView
              proposal={projectData.proposal}
              trackingCode={projectData.trackingCode}
              onResponded={() => tracking.refetch()}
            />
          )}
        </AnimatedSection>
      )}

      {resumeData && !isFetching && (
        <AnimatedSection className="mt-8">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">{t.insurance.trackingCode}</p>
                <p className="ltr font-mono text-base font-semibold tracking-widest text-text-primary">
                  {resumeData.trackingCode}
                </p>
              </div>
              <Badge variant="info">{t.join.statuses[resumeData.status]}</Badge>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.submittedAt}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {formatDate(resumeData.submittedAt, locale)}
                </dd>
              </div>
            </dl>

            <p className="mt-6 text-sm text-text-secondary">{t.join.successBody}</p>
          </Card>
        </AnimatedSection>
      )}

      {consultationData && !isFetching && (
        <AnimatedSection className="mt-8">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">{t.insurance.trackingCode}</p>
                <p className="ltr font-mono text-base font-semibold tracking-widest text-text-primary">
                  {consultationData.trackingCode}
                </p>
              </div>
              <Badge
                variant={
                  consultationData.status === 'CANCELLED'
                    ? 'danger'
                    : consultationData.status === 'COMPLETED'
                      ? 'success'
                      : 'info'
                }
              >
                {t.consult.statuses[consultationData.status]}
              </Badge>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-muted">{t.consult.topicLabel}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {t.consult.topics[consultationData.topic]}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.consult.modeLabel}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {t.consult.modes[consultationData.preferredMode]}
                </dd>
              </div>
              {consultationData.expert && (
                <div>
                  <dt className="text-xs text-text-muted">{t.consult.expertLabel}</dt>
                  <dd className="mt-1 text-sm text-text-primary">
                    {consultationData.expert.fullName}
                  </dd>
                </div>
              )}
              {consultationData.scheduledAt && (
                <div>
                  <dt className="text-xs text-text-muted">{t.consult.scheduledFor}</dt>
                  <dd className="mt-1 text-sm text-text-primary">
                    {formatDate(consultationData.scheduledAt, locale)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.submittedAt}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {formatDate(consultationData.createdAt, locale)}
                </dd>
              </div>
            </dl>

            {consultationData.availability.length > 0 && (
              <div className="mt-6">
                <p className="text-xs text-text-muted">{t.consult.yourWindows}</p>
                <ul className="mt-1 flex flex-wrap gap-2">
                  {consultationData.availability.map((window) => (
                    <li key={`${window.day}-${window.part}`}>
                      <Badge variant="default">
                        {formatDate(window.day, locale)} · {t.consult.parts[window.part]}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Only while there is something to call off. The server refuses a
                completed or already cancelled request, and a button that can
                only produce an error is worse than no button. There is no
                email or SMS here, so the code is the only way back to this
                request — which is exactly why cancelling has to live on it. */}
            {consultationData.status !== 'COMPLETED' &&
              consultationData.status !== 'CANCELLED' && (
                <div className="mt-6 border-t border-border-default pt-4">
                  <Button
                    variant="outline"
                    isLoading={cancelConsultation.isPending}
                    onClick={async () => {
                      if (!window.confirm(t.consult.cancelConfirm)) return;
                      try {
                        await cancelConsultation.mutateAsync(consultationData.trackingCode);
                        await tracking.refetch();
                        showToast(t.consult.cancelled, 'success');
                      } catch (error) {
                        showToast(apiMessage(error, t.common.error), 'error');
                      }
                    }}
                  >
                    {t.consult.cancel}
                  </Button>
                </div>
              )}
          </Card>
        </AnimatedSection>
      )}

      {code && isError && !isFetching && (
        <div className="mt-8">
          <EmptyState title={t.insurance.trackNotFoundTitle} description={t.insurance.trackNotFoundBody} />
        </div>
      )}

      {data && !isFetching && (
        <AnimatedSection className="mt-8">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-text-muted">{t.insurance.trackingCode}</p>
                <p className="ltr font-mono text-base font-semibold tracking-widest text-text-primary">
                  {data.trackingCode}
                </p>
              </div>
              <Badge variant={leadStatusBadgeVariant(data.status as LeadStatus)}>
                {leadStatusLabel(t, data.status as LeadStatus)}
              </Badge>
            </div>

            <dl className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.product}</dt>
                <dd className="mt-1 text-sm text-text-primary">
                  {(locale === 'fa' ? data.productTitle : data.productTitleEn) ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.submittedAt}</dt>
                <dd className="mt-1 text-sm text-text-primary">{formatDate(data.submittedAt, locale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.insurance.lastUpdated}</dt>
                <dd className="mt-1 text-sm text-text-primary">{formatDate(data.updatedAt, locale)}</dd>
              </div>
              {data.callbackScheduledAt && (
                <div>
                  <dt className="text-xs text-text-muted">{t.insurance.callbackScheduled}</dt>
                  <dd className="mt-1 text-sm text-text-primary">
                    {formatDate(data.callbackScheduledAt, locale)}
                  </dd>
                </div>
              )}
            </dl>

            {/* Deliberately no name, phone or answers: a tracking code is not a
                secret, so this page must stay useless to anyone who finds one. */}
            <p className="mt-6 text-xs text-text-muted">{t.insurance.trackPrivacyNote}</p>
          </Card>
        </AnimatedSection>
      )}
    </div>
  );
}
