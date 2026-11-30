import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The staff side of the shared Business record: who sits on a business's
 * team, and who an intake may attach to it.
 *
 * Membership is the only door between a public form and somebody else's
 * footprint, so both directions are pinned here: the desk's add/remove, and
 * the intake guard that refuses a business the caller does not belong to.
 */

const mocks = vi.hoisted(() => ({
  prisma: {
    business: { findUnique: vi.fn() },
    user: { findFirst: vi.fn() },
    businessMember: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      upsert: vi.fn(),
      delete: vi.fn(),
    },
    jobPost: { count: vi.fn(), findMany: vi.fn() },
    freelanceProject: { count: vi.fn(), findMany: vi.fn() },
    insuranceRequest: { count: vi.fn(), findMany: vi.fn() },
    projectRequest: { count: vi.fn(), findMany: vi.fn() },
    consultationRequest: { count: vi.fn(), findMany: vi.fn() },
    service: { count: vi.fn(), findMany: vi.fn() },
    contactMessage: { count: vi.fn(), findMany: vi.fn() },
    company: { count: vi.fn(), findMany: vi.fn() },
  },
}));

vi.mock('../config/database.js', () => ({ prisma: mocks.prisma }));

import {
  addMember,
  getBusinessOverview,
  removeMember,
  resolveIntakeBusinessId,
} from './business-overview.service.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('adding a member', () => {
  const business = { id: 'b1', ownerId: 'owner' };

  it('refuses a business that does not exist', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue(null);

    await expect(addMember('missing', 'u1', 'STAFF')).rejects.toThrow(/پیدا نشد/);
    expect(mocks.prisma.businessMember.upsert).not.toHaveBeenCalled();
  });

  it('refuses a user that does not exist', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue(business);
    mocks.prisma.user.findFirst.mockResolvedValue(null);

    await expect(addMember('b1', 'ghost', 'STAFF')).rejects.toThrow(/کاربر پیدا نشد/);
    expect(mocks.prisma.businessMember.upsert).not.toHaveBeenCalled();
  });

  it('upserts, so granting a role to an existing member changes the role', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue(business);
    mocks.prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
    mocks.prisma.businessMember.upsert.mockResolvedValue({ id: 'm1', role: 'MANAGER' });

    await addMember('b1', 'u1', 'MANAGER');

    const args = mocks.prisma.businessMember.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ businessId_userId: { businessId: 'b1', userId: 'u1' } });
    expect(args.create).toMatchObject({ businessId: 'b1', userId: 'u1', role: 'MANAGER' });
    expect(args.update).toEqual({ role: 'MANAGER' });
  });
});

describe('removing a member', () => {
  it('refuses a membership that does not exist', async () => {
    mocks.prisma.businessMember.findUnique.mockResolvedValue(null);

    await expect(removeMember('b1', 'u1')).rejects.toThrow(/عضو/);
    expect(mocks.prisma.businessMember.delete).not.toHaveBeenCalled();
  });

  it('deletes the row the pair names', async () => {
    mocks.prisma.businessMember.findUnique.mockResolvedValue({ id: 'm1' });

    await removeMember('b1', 'u1');

    expect(mocks.prisma.businessMember.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });
});

describe('the intake guard', () => {
  it('ignores a guest entirely, even with a businessId', async () => {
    await expect(resolveIntakeBusinessId(undefined, 'b1')).resolves.toBeNull();
    expect(mocks.prisma.business.findUnique).not.toHaveBeenCalled();
  });

  it('returns null when no business was named', async () => {
    await expect(resolveIntakeBusinessId('u1', undefined)).resolves.toBeNull();
  });

  it('refuses a business that does not exist', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue(null);

    await expect(resolveIntakeBusinessId('u1', 'missing')).rejects.toThrow(/کسب‌وکار/);
  });

  it('accepts the owner without a membership row', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'u1' });

    await expect(resolveIntakeBusinessId('u1', 'b1')).resolves.toBe('b1');
    expect(mocks.prisma.businessMember.findUnique).not.toHaveBeenCalled();
  });

  it('accepts a member', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue({ id: 'm1' });

    await expect(resolveIntakeBusinessId('u1', 'b1')).resolves.toBe('b1');
  });

  it('refuses a stranger', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', ownerId: 'someone-else' });
    mocks.prisma.businessMember.findUnique.mockResolvedValue(null);

    await expect(resolveIntakeBusinessId('u1', 'b1')).rejects.toThrow(/عضو این کسب‌وکار نیستید/);
  });
});

describe('the overview', () => {
  const emptyModule = (delegate: { count: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> }) => {
    delegate.count.mockResolvedValue(0);
    delegate.findMany.mockResolvedValue([]);
  };

  beforeEach(() => {
    for (const delegate of [
      mocks.prisma.jobPost,
      mocks.prisma.freelanceProject,
      mocks.prisma.insuranceRequest,
      mocks.prisma.projectRequest,
      mocks.prisma.consultationRequest,
      mocks.prisma.service,
      mocks.prisma.contactMessage,
      mocks.prisma.company,
    ]) {
      emptyModule(delegate);
    }
    mocks.prisma.businessMember.findMany.mockResolvedValue([]);
  });

  it('refuses a business that does not exist', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue(null);

    await expect(getBusinessOverview('missing')).rejects.toThrow(/پیدا نشد/);
  });

  it('answers with the record, the team, and a count + recent slice per module', async () => {
    mocks.prisma.business.findUnique.mockResolvedValue({ id: 'b1', name: 'چاپخانه' });
    mocks.prisma.businessMember.findMany.mockResolvedValue([{ id: 'm1', role: 'OWNER' }]);
    mocks.prisma.jobPost.count.mockResolvedValue(7);
    mocks.prisma.jobPost.findMany.mockResolvedValue([{ id: 'j1' }]);

    const result = await getBusinessOverview('b1');

    expect(result.business).toMatchObject({ id: 'b1' });
    expect(result.members).toHaveLength(1);
    for (const key of [
      'jobPosts',
      'freelanceProjects',
      'insuranceRequests',
      'projectRequests',
      'consultationRequests',
      'services',
      'contactMessages',
      'companies',
    ] as const) {
      expect(result.modules[key]).toHaveProperty('count');
      expect(result.modules[key]).toHaveProperty('recent');
    }
    expect(result.modules.jobPosts).toEqual({ count: 7, recent: [{ id: 'j1' }] });
    // Five recent rows, newest first — the overview is a summary, not a queue.
    expect(mocks.prisma.jobPost.findMany.mock.calls[0][0]).toMatchObject({
      where: { businessId: 'b1' },
      take: 5,
      orderBy: { createdAt: 'desc' },
    });
  });
});
