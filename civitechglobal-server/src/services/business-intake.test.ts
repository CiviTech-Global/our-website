import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * businessId on the public intakes.
 *
 * A signed-in caller may attach a request to a business they own or belong
 * to; a stranger is refused; a guest's businessId is ignored outright, and
 * the intake works exactly as it did before the field existed.
 */

const mocks = vi.hoisted(() => ({
  prisma: {
    business: { findUnique: vi.fn() },
    businessMember: { findUnique: vi.fn() },
    consultationRequest: { create: vi.fn() },
  },
  verifyPhoneToken: vi.fn(() => '09120000001'),
  create: vi.fn(async (row: unknown) => ({ id: 'r1', createdAt: new Date(), ...(row as object) })),
  findBySlug: vi.fn(async () => ({
    id: 'p1',
    slug: 'third-party',
    title: 'ثالث',
    intakeMode: 'CALLBACK',
    category: { title: 'خودرو' },
  })),
}));

vi.mock('../config/database.js', () => ({ prisma: mocks.prisma }));
vi.mock('./sms/index.js', () => ({ canSendSms: () => true }));
vi.mock('./sms/dispatch.js', () => ({ sendSmsSafely: vi.fn(), scheduledTokens: vi.fn(() => ({})) }));
vi.mock('./otp.service.js', () => ({ verifyPhoneToken: mocks.verifyPhoneToken }));
vi.mock('./notify.service.js', () => ({ publishNewRequest: vi.fn() }));
vi.mock('./notifications.service.js', () => ({ notifySafely: vi.fn(), notifyStaffSafely: vi.fn() }));
vi.mock('../database/prisma/repositories/insurance-request.repository.js', () => ({
  insuranceRequestRepository: { createFromWeb: mocks.create },
}));
vi.mock('../database/prisma/repositories/insurance-product.repository.js', () => ({
  insuranceProductRepository: { findBySlug: mocks.findBySlug },
}));
vi.mock('../insurance/catalog/index.js', () => ({
  CATALOG_VERSION: 1,
  getProduct: () => ({ slug: 'third-party', title: { fa: 'ثالث' }, intakeMode: 'CALLBACK', fields: [] }),
}));
vi.mock('../insurance/catalog/schema.js', () => ({
  validateAnswers: () => ({ ok: true, answers: { fullName: 'الف ب', city: 'تهران' } }),
}));

const { submitRequest } = await import('./insurance-request.service.js');
const { createRequest } = await import('./consultation.service.js');

const insuranceBase = {
  productSlug: 'third-party',
  phoneToken: 'tok',
  answers: {},
  email: 'a@example.com',
};

const consultationBase = {
  fullName: 'الف ب',
  phone: '09120000001',
  topic: 'TECHNICAL' as const,
  availability: [{ day: '2099-01-01', part: 'MORNING' as const }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.prisma.consultationRequest.create.mockResolvedValue({
    id: 'c1',
    trackingCode: 'CODE123456',
    createdAt: new Date(),
  });
});

describe('insurance intake', () => {
  it('attaches the business when the caller is a member', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue({ id: 'm1' });

    await submitRequest({ ...insuranceBase, businessId: 'b1', userId: 'u1' });

    const row = mocks.create.mock.calls[0][0] as { businessId: string | null };
    expect(row.businessId).toBe('b1');
  });

  it('attaches the business when the caller is its owner', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'u1' });

    await submitRequest({ ...insuranceBase, businessId: 'b1', userId: 'u1' });

    const row = mocks.create.mock.calls[0][0] as { businessId: string | null };
    expect(row.businessId).toBe('b1');
  });

  it('refuses a business the caller has nothing to do with', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue(null);

    await expect(submitRequest({ ...insuranceBase, businessId: 'b1', userId: 'u1' })).rejects.toThrow(
      /عضو این کسب‌وکار نیستید/
    );
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('ignores the field for a guest, and files the request as before', async () => {
    await submitRequest({ ...insuranceBase, businessId: 'b1' });

    const row = mocks.create.mock.calls[0][0] as { businessId: string | null };
    expect(row.businessId).toBeNull();
    expect(mocks.prisma.business.findUnique).not.toHaveBeenCalled();
  });
});

describe('consultation intake', () => {
  it('attaches the business when the caller is a member', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue({ id: 'm1' });

    await createRequest({ ...consultationBase, businessId: 'b1' }, new Date(), 'u1');

    const data = mocks.prisma.consultationRequest.create.mock.calls[0][0].data as { businessId: string | null };
    expect(data.businessId).toBe('b1');
  });

  it('refuses a stranger naming the business', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue(null);

    await expect(createRequest({ ...consultationBase, businessId: 'b1' }, new Date(), 'u1')).rejects.toThrow(
      /عضو این کسب‌وکار نیستید/
    );
    expect(mocks.prisma.consultationRequest.create).not.toHaveBeenCalled();
  });

  it('ignores the field for a guest', async () => {
    await createRequest({ ...consultationBase, businessId: 'b1' });

    const data = mocks.prisma.consultationRequest.create.mock.calls[0][0].data as { businessId: string | null };
    expect(data.businessId).toBeNull();
  });
});
