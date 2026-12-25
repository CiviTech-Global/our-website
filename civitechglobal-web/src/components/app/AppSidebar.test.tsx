import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppShell } from './AppShell';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import type { NavModule } from './navigation';

vi.mock('@/contexts/AuthProvider', () => ({
  useAuth: () => ({
    user: { firstName: 'Sara', lastName: 'Ahmadi', email: 'sara@example.com', role: 'ADMIN', permissions: [] },
    logout: vi.fn(),
  }),
}));
vi.mock('@/contexts/ThemeProvider', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

const modules: NavModule[] = [
  {
    id: 'home',
    label: 'Home',
    icon: null,
    sections: [{ id: 'main', items: [{ to: '/admin', label: 'Overview', icon: null, end: true }] }],
  },
  {
    id: 'market',
    label: 'Marketplace',
    icon: null,
    sections: [
      {
        id: 'jobs',
        label: 'Jobs',
        items: [
          { to: '/admin/job-postings', label: 'Job postings', icon: null, count: 3 },
          { to: '/admin/applications', label: 'Applications', icon: null },
        ],
      },
      {
        id: 'books',
        label: 'Book market',
        items: [{ to: '/admin/books', label: 'Book offers', icon: null }],
      },
    ],
  },
];

function renderAt(path: string) {
  return render(
    <LocaleProvider locale="en">
      <MemoryRouter initialEntries={[path]}>
        <AppShell panel="admin" modules={modules}>
          <span />
        </AppShell>
      </MemoryRouter>
    </LocaleProvider>
  );
}

const sidebar = () => screen.getByRole('navigation', { name: 'Main navigation' });

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('civitech-locale', 'en');
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
});

describe('AppSidebar', () => {
  it('folds the other areas, with the number waiting inside each', async () => {
    const user = userEvent.setup();
    renderAt('/admin');

    const area = within(sidebar()).getByRole('button', { name: /Marketplace/ });
    expect(area).toHaveAttribute('aria-expanded', 'false');
    expect(within(area).getByText('3')).toBeInTheDocument();
    expect(within(sidebar()).queryByRole('link', { name: /Job postings/ })).not.toBeInTheDocument();

    await user.click(area);
    expect(within(sidebar()).getByRole('link', { name: /Job postings/ })).toBeInTheDocument();
  });

  it('opens an area on arriving in it', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    await user.type(screen.getByRole('searchbox', { name: 'Find a page…' }), 'offers{Enter}');

    // The search went there and cleared itself; the list shows where that is.
    expect(within(sidebar()).getByRole('link', { name: 'Book offers' })).toHaveAttribute('aria-current', 'page');
    expect(within(sidebar()).getByRole('button', { name: 'Marketplace' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('says so when no page has that name', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    await user.type(screen.getByRole('searchbox', { name: 'Find a page…' }), 'zzz');
    expect(within(sidebar()).getByRole('status')).toHaveTextContent('No page by that name.');
  });

  it('takes the cursor to the search on Ctrl K, even with the sidebar hidden', async () => {
    const user = userEvent.setup();
    renderAt('/admin');
    await user.click(screen.getByRole('button', { name: 'Hide sidebar' }));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    await user.keyboard('{Control>}k{/Control}');
    expect(screen.getByRole('searchbox', { name: 'Find a page…' })).toHaveFocus();
  });

  it('names everything on screen, so nothing needs a tooltip', () => {
    renderAt('/admin/books');
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    for (const el of sidebar().querySelectorAll('a, button')) {
      expect(el).not.toHaveAttribute('title');
      expect(el.textContent?.trim()).not.toBe('');
    }
  });
});
