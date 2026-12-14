import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/i18n/LocaleProvider';
import n from '@/i18n/dashboard-nav/fa';

/** The one place the dashboard mentions verification, in each state. */

const mocks = vi.hoisted(() => ({
  role: 'USER',
  status: undefined as string | undefined,
  enabled: [] as boolean[],
}));

vi.mock('@/contexts/AuthProvider', () => ({
  useAuth: () => ({ user: { role: mocks.role } }),
}));
vi.mock('@/api/marketplace', () => ({
  useOwnVerification: (enabled: boolean) => {
    mocks.enabled.push(enabled);
    return { data: mocks.status ? { status: mocks.status } : undefined };
  },
}));

const { SellerStatus } = await import('./SellerStatus');

function show() {
  return render(
    <MemoryRouter>
      <LocaleProvider>
        <SellerStatus />
      </LocaleProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mocks.role = 'USER';
  mocks.status = undefined;
  mocks.enabled = [];
});

describe('SellerStatus', () => {
  it('tells a new member browsing is free and offers the check', () => {
    show();
    expect(screen.getByText(n.sellerNeeded)).toBeTruthy();
    expect(screen.getByRole('link', { name: n.sellerCta }).getAttribute('href')).toBe('/dashboard/verification');
  });

  it('shows a verified seller no call to action', () => {
    mocks.status = 'APPROVED';
    show();
    expect(screen.getByText(n.sellerVerified)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('points a rejected member at the reviewer note', () => {
    mocks.status = 'REJECTED';
    show();
    expect(screen.getByRole('link', { name: n.sellerCtaView })).toBeTruthy();
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('never asks %s staff, and does not even fetch', (role) => {
    mocks.role = role;
    show();
    expect(screen.getByText(n.sellerStaff)).toBeTruthy();
    expect(mocks.enabled.every((value) => value === false)).toBe(true);
  });
});
