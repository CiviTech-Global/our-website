import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import HomePage from './HomePage';
import fa from '@/i18n/fa';

// The real Persian dictionary, so the page is tested with its actual copy.
vi.mock('@/i18n/LocaleProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/LocaleProvider')>()),
  useLocale: () => ({ locale: 'fa', setLocale: vi.fn(), t: fa }),
}));

const collection = vi.hoisted(() => ({ data: undefined as unknown }));
vi.mock('@/api/showcase', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/showcase')>()),
  usePublicProjects: () => collection,
}));

vi.mock('@/api/capabilities', () => ({
  useAppDownloads: () => undefined,
}));

function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{decodeURIComponent((pathname + search).replace(/\+/g, ' '))}</output>;
}

function renderHome() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <HomePage />
        <Address />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const work = (id: string, coverUrl: string | null) => ({
  id,
  title: `Work ${id}`,
  summary: 'What it is.',
  outcome: null,
  category: null,
  kind: null,
  client: null,
  coverUrl,
  screenshots: [],
});

beforeEach(() => {
  collection.data = undefined;
});

describe('HomePage', () => {
  it('opens with what the reader gets back, and one field to start with', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fa.studio.heroTitle);
    // The same first step opens and closes the page; nothing else asks.
    expect(screen.getAllByRole('textbox', { name: fa.studio.needLabel })).toHaveLength(2);
  });

  it('carries the sentence to the request page', async () => {
    const user = userEvent.setup();
    renderHome();
    await user.type(screen.getAllByRole('textbox')[0], 'سفارش‌ها را دستی ثبت می‌کنیم{Enter}');
    expect(screen.getByTestId('address')).toHaveTextContent('/start-project?need=سفارش‌ها را دستی ثبت می‌کنیم');
  });

  it('starts each offer with its own choice made', () => {
    renderHome();
    const offers = [...document.querySelectorAll('#services a')];
    expect(offers.map((offer) => offer.getAttribute('href'))).toEqual(
      ['web', 'mobile', 'systems', 'data', 'ai', 'integration', 'design', 'rescue', 'custom'].map(
        (kind) => `/start-project?package=${kind}`,
      ),
    );
  });

  it('stops suggesting examples once the reader is in the field', async () => {
    const user = userEvent.setup();
    renderHome();
    const field = screen.getAllByRole('textbox')[0];
    await user.click(field);
    expect(fa.studio.needIdeas).toContain(field.getAttribute('placeholder'));
  });

  it('works out what a repeated job costs, and takes the figure along', () => {
    renderHome();
    const [people, hours, cost] = screen.getAllByRole('slider');
    fireEvent.change(people, { target: { value: '2' } });
    fireEvent.change(hours, { target: { value: '5' } });
    fireEvent.change(cost, { target: { value: '100000' } });
    // 2 people × 5 hours × 52 weeks × 100,000
    expect(document.querySelector('output')).toHaveTextContent('۵۲٬۰۰۰٬۰۰۰ تومان');
    const need = new URL(screen.getByRole('link', { name: fa.studio.payCta }).getAttribute('href')!, 'http://x').searchParams.get('need');
    expect(need).toContain('۵۲٬۰۰۰٬۰۰۰ تومان');
  });

  it('shows three pieces of work, those with a picture first', () => {
    collection.data = [work('a', null), work('b', '/x'), work('c', null), work('d', '/y')];
    renderHome();
    const links = screen.getAllByRole('link', { name: /Work/ }).map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/portfolio/b', '/portfolio/d', '/portfolio/a']);
  });

  it('shows no empty section while there is no work to show', () => {
    renderHome();
    expect(screen.queryByText(fa.studio.workTitle)).not.toBeInTheDocument();
  });

  it('keeps the other sections of the platform out of the page', () => {
    renderHome();
    for (const name of [fa.nav.localMarket, fa.nav.insurance, fa.nav.jobs, fa.nav.freelance]) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument();
    }
  });

  it('answers four questions, folded', () => {
    renderHome();
    const accordions = document.querySelectorAll('details');
    expect(accordions).toHaveLength(4);
    for (const accordion of accordions) expect(accordion).not.toHaveAttribute('open');
  });

  it('has one h1 and no skipped heading levels', () => {
    renderHome();
    const levels = screen.getAllByRole('heading').map((h) => Number(h.tagName[1]));
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]).toBeLessThanOrEqual(levels[i - 1] + 1);
    }
  });
});
