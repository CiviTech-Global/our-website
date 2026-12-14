import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Who the selling gate lets through: an approved check, an account staff
 * vouched for, and staff themselves. Everybody else is told what to do next.
 */
const mocks = vi.hoisted(() => ({
  verification: vi.fn(),
  user: vi.fn(),
}));

vi.mock('../config/database.js', () => ({
  prisma: {
    userVerification: { findUnique: mocks.verification },
    user: { findUnique: mocks.user },
  },
}));

import { assertVerified, missingDocuments } from './verification.service.js';

beforeEach(() => {
  mocks.verification.mockReset().mockResolvedValue(null);
  mocks.user.mockReset().mockResolvedValue({ staffVouchedAt: null, role: 'USER' });
});

describe('assertVerified', () => {
  it('lets an approved seller through', async () => {
    mocks.verification.mockResolvedValue({ status: 'APPROVED' });
    await expect(assertVerified('u1')).resolves.toBeUndefined();
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('never asks %s staff to verify', async (role) => {
    mocks.user.mockResolvedValue({ staffVouchedAt: null, role });
    await expect(assertVerified('u1')).resolves.toBeUndefined();
  });

  it('lets an account staff vouched for through', async () => {
    mocks.user.mockResolvedValue({ staffVouchedAt: new Date(), role: 'USER' });
    await expect(assertVerified('u1')).resolves.toBeUndefined();
  });

  it('stops an unverified member with a 403 that says what to do', async () => {
    await expect(assertVerified('u1')).rejects.toMatchObject({ statusCode: 403 });
  });

  it('stops a member whose check is still pending', async () => {
    mocks.verification.mockResolvedValue({ status: 'PENDING' });
    await expect(assertVerified('u1')).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('missingDocuments', () => {
  it.each(['NATIONAL_ID_CARD', 'PASSPORT', 'DRIVING_LICENCE', 'BIRTH_CERTIFICATE', 'RESIDENCE_PERMIT'] as const)(
    'accepts %s alone as the identity document',
    (kind) => {
      expect(missingDocuments('INDIVIDUAL', [kind])).toEqual([]);
    },
  );

  it('does not take a card receipt alone: it has no photograph', () => {
    expect(missingDocuments('INDIVIDUAL', ['NATIONAL_ID_RECEIPT'])).toEqual(['IDENTITY_DOCUMENT']);
  });

  it('asks a company for its registration as well as the operator ID', () => {
    expect(missingDocuments('COMPANY', ['PASSPORT'])).toEqual(['COMPANY_REGISTRATION']);
    expect(missingDocuments('COMPANY', ['PASSPORT', 'COMPANY_REGISTRATION'])).toEqual([]);
  });
});
