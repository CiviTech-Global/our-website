import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Attribution capture (W7). The two things that matter: a row is created
 * exactly when there is something to record, and a failure to record it can
 * never cost the intake it rode in on.
 */

const mocks = vi.hoisted(() => ({
  create: vi.fn(async () => ({ id: 'attr-1' })),
}));

vi.mock('../config/database.js', () => ({
  prisma: { attribution: { create: mocks.create } },
}));
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { captureAttribution, hasAttribution } = await import('./attribution.service.js');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('hasAttribution', () => {
  it('is false with nothing at all, or only blank strings', () => {
    expect(hasAttribution(undefined)).toBe(false);
    expect(hasAttribution({})).toBe(false);
    expect(hasAttribution({ utmSource: '  ', referrer: '' })).toBe(false);
  });

  it('is true when any single field carries something', () => {
    expect(hasAttribution({ utmSource: 'instagram' })).toBe(true);
    expect(hasAttribution({ referrer: 'https://example.com/post' })).toBe(true);
    expect(hasAttribution({ landingPath: '/insurance' })).toBe(true);
  });
});

describe('captureAttribution', () => {
  it('creates one row linked to the intake, with the user when signed in', async () => {
    await captureAttribution(
      {
        utmSource: ' instagram ',
        utmMedium: 'story',
        utmCampaign: 'winter',
        referrer: 'https://instagram.com/',
        landingPath: '/insurance/car',
      },
      { insuranceRequestId: 'req-1' },
      'user-1',
    );

    expect(mocks.create).toHaveBeenCalledOnce();
    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data).toMatchObject({
      utmSource: 'instagram',
      utmMedium: 'story',
      utmCampaign: 'winter',
      utmTerm: null,
      utmContent: null,
      referrer: 'https://instagram.com/',
      landingPath: '/insurance/car',
      userId: 'user-1',
      insuranceRequestId: 'req-1',
    });
  });

  it('records for guests too — attribution is anonymous-safe', async () => {
    await captureAttribution({ utmSource: 'google' }, { projectRequestId: 'proj-1' });

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data.userId).toBeNull();
    expect(data.projectRequestId).toBe('proj-1');
  });

  it('writes no row when there is nothing worth recording', async () => {
    await captureAttribution({}, { consultationRequestId: 'c-1' });
    await captureAttribution(undefined, { consultationRequestId: 'c-1' });

    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('clamps an overlong referrer rather than failing the insert', async () => {
    await captureAttribution({ referrer: `https://example.com/${'a'.repeat(500)}` }, { insuranceRequestId: 'r' });

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: { referrer: string } }])[0].data;
    expect(data.referrer).toHaveLength(300);
  });

  it('swallows a database failure — the lead matters more than its source', async () => {
    mocks.create.mockRejectedValue(new Error('db down'));

    await expect(
      captureAttribution({ utmSource: 'instagram' }, { insuranceRequestId: 'req-1' }),
    ).resolves.toBeUndefined();
  });
});
