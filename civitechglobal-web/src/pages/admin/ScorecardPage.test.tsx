import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import type { ScorecardResponse } from '@/api/scorecard';

/**
 * The scorecard, rendered. The service tests cover how the numbers are
 * computed; these cover the promises the screen makes about them: a null is
 * an honest "—" and never a zero, and money is Toman in the reader's digits.
 */

const mocks = vi.hoisted(() => ({
  data: undefined as ScorecardResponse | undefined,
}));

vi.mock('@/api/scorecard', () => ({
  useScorecard: () => ({ data: mocks.data, isLoading: false, isError: false }),
}));

const { default: ScorecardPage } = await import('./ScorecardPage');

function response(over: Partial<ScorecardResponse['numbers']> = {}, source: 'live' | 'snapshot' = 'live'): ScorecardResponse {
  return {
    week: { start: '2026-11-23T20:30:00.000Z', end: '2026-11-30T20:30:00.000Z' },
    source,
    snapshots: [],
    numbers: {
      businesses: {
        newThisWeek: 3,
        pendingReview: 2,
        approvedThisWeek: 1,
        activeThisWeek: 12,
        medianReviewTurnaroundHours: null,
      },
      crossSell: { insurance: 1, projects: 0, consultations: 2 },
      users: { newThisWeek: 9, jobApplications: 4, bids: 7 },
      insurance: {
        newRequests: 5,
        quoted: 2,
        won: 1,
        lost: 1,
        closeRate: 0.5,
        commissionIrt: '2000000',
        renewalsDueNext30Days: 3,
      },
      software: { newRequests: 2, proposalsSent: 1, pipelineValueIrt: null },
      money: {
        revenueByStreamIrt: {
          BUSINESS_PLAN: '0',
          USER_PLAN: '0',
          MARKETPLACE_COMMISSION: '0',
          CONSULTATION_COMMISSION: '0',
          FREELANCE_FEE: '0',
          TRAINING: '0',
          BOOST: '0',
          INSURANCE_COMMISSION: '2000000',
          SOFTWARE: '0',
        },
        totalRevenueIrt: '12500000',
        revenuePerActiveBusinessIrt: null,
      },
      service: { ticketsOpened: 6, slaBreached: 1 },
      plans: { quotaEventsByFeature: {}, activeSubscriptions: 8 },
      ...over,
    },
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/admin/scorecard']}>
      <LocaleProvider>
        <ScorecardPage />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.data = response();
});

describe('the scorecard page', () => {
  it('renders a null as an honest dash, never as zero', () => {
    renderPage();

    // Three nulls in the fixture: the median turnaround, the pipeline value
    // and the revenue per active business. A ۰ in their place would be a fake
    // zero — a number the business never had.
    const dashes = screen.getAllByText('—');
    expect(dashes.length).toBeGreaterThanOrEqual(3);
  });

  it('formats money as grouped Toman in Persian digits', () => {
    renderPage();

    // 12500000 → ۱۲٬۵۰۰٬۰۰۰, the grouping Intl gives fa-IR.
    expect(screen.getByText(/۱۲٬۵۰۰٬۰۰۰/)).toBeInTheDocument();
    // The commission appears twice — in the insurance section and as the
    // insurance stream's revenue row — and both are formatted the same way.
    expect(screen.getAllByText(/۲٬۰۰۰٬۰۰۰/).length).toBeGreaterThanOrEqual(2);
  });

  it('shows the close rate as a percentage', () => {
    renderPage();

    expect(screen.getByText(/۵۰٪|50%/)).toBeInTheDocument();
  });

  it('says whether the numbers are frozen or live', () => {
    renderPage();
    expect(screen.getByText('زنده')).toBeInTheDocument();
  });

  it('marks a stored week as a snapshot', () => {
    mocks.data = response({}, 'snapshot');
    renderPage();
    expect(screen.getByText('ثبت‌شده')).toBeInTheDocument();
  });

  it('lists the pipeline legs when proposals priced them', () => {
    mocks.data = response({
      software: {
        newRequests: 2,
        proposalsSent: 1,
        pipelineValueIrt: { min: '1000000', likely: '2000000', max: null },
      },
    });
    renderPage();

    expect(screen.getByText(/۱٬۰۰۰٬۰۰۰ تومان \/ ۲٬۰۰۰٬۰۰۰ تومان \/ —/)).toBeInTheDocument();
  });
});
