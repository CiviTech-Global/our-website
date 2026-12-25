import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import StartProjectPage from './StartProjectPage';
import en from '@/i18n/en';

const mocks = vi.hoisted(() => ({
  submit: vi.fn(),
  user: null as null | Record<string, string>,
}));

vi.mock('@/i18n/LocaleProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n/LocaleProvider')>()),
  useLocale: () => ({ locale: 'en', setLocale: vi.fn(), t: en }),
}));
vi.mock('@/contexts/AuthProvider', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/api/projects', () => ({
  useSubmitProjectRequest: () => ({ mutateAsync: mocks.submit, isPending: false }),
}));
vi.mock('@/components/account/SavedToAccount', () => ({ SavedToAccount: () => null }));

const open = (address = '/start-project') =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <StartProjectPage />
    </MemoryRouter>
  );
const field = (name: string) => screen.getByLabelText(name);

beforeEach(() => {
  mocks.user = null;
  mocks.submit.mockReset().mockResolvedValue({ trackingCode: 'ABC123', attachmentCount: 0 });
  window.scrollTo = vi.fn() as never;
});

describe('StartProjectPage', () => {
  it('sends a request from three answers', async () => {
    const user = userEvent.setup();
    open();
    await user.type(field(en.studio.startNeed), 'An app for the orders of my shop');
    await user.type(field(en.project.contactName), 'Sara Ahmadi');
    await user.type(field(en.project.phone), '09121234567');
    await user.click(screen.getByRole('button', { name: en.studio.startSubmit }));

    expect(await screen.findByText('ABC123')).toBeInTheDocument();
    const { payload } = mocks.submit.mock.calls[0][0];
    expect(payload).toMatchObject({
      summary: 'An app for the orders of my shop',
      contactName: 'Sara Ahmadi',
      phone: '09121234567',
    });
    expect(payload.email).toBeUndefined();
  });

  it('starts with the sentence written on the page before', () => {
    open(`/start-project?${new URLSearchParams({ need: 'We type every order by hand' })}`);
    expect(field(en.studio.startNeed)).toHaveValue('We type every order by hand');
  });

  it('starts with the offer that was chosen', () => {
    open('/start-project?package=ordering-inventory');
    expect(field(en.studio.startNeed)).toHaveValue(en.home.pkg2Title);
    expect(field(en.project.projectType)).toHaveValue('MOBILE_APP');
  });

  it('starts with the kind of software that was chosen', () => {
    open('/start-project?package=data');
    expect(field(en.studio.startNeed)).toHaveValue(`${en.studio.kinds.data.title}: ${en.studio.kinds.data.name}`);
    expect(field(en.project.projectType)).toHaveValue('DATA_PLATFORM');
  });

  it('knows a signed-in reader', () => {
    mocks.user = { firstName: 'Sara', lastName: 'Ahmadi', phone: '09121234567', email: 'sara@example.com' };
    open();
    expect(field(en.project.contactName)).toHaveValue('Sara Ahmadi');
    expect(field(en.project.phone)).toHaveValue('09121234567');
  });

  it('says what is missing and goes to the first of it', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: en.studio.startSubmit }));
    expect(screen.getByText(en.studio.errNeed)).toBeInTheDocument();
    expect(mocks.submit).not.toHaveBeenCalled();
    await waitFor(() => expect(field(en.studio.startNeed)).toHaveFocus());
  });
});
