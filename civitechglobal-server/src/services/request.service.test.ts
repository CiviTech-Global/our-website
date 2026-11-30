import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  insuranceRequestRepository: {
    findManyWithRelations: vi.fn(),
    findFirstWithRelations: vi.fn(),
    count: vi.fn(async () => 0),
    updateStatus: vi.fn(),
    assign: vi.fn(),
  },
  userRepository: {
    findUnique: vi.fn(),
  },
  revenueEntry: {
    findFirst: vi.fn(async () => null),
  },
  recordRevenue: vi.fn(async () => ({ id: 'rev-1' })),
}));

vi.mock('../database/prisma/repositories/insurance-request.repository.js', () => ({
  insuranceRequestRepository: mocks.insuranceRequestRepository,
}));
vi.mock('../database/prisma/repositories/user.repository.js', () => ({
  userRepository: mocks.userRepository,
}));
vi.mock('../config/database.js', () => ({
  prisma: { revenueEntry: mocks.revenueEntry },
}));
vi.mock('./revenue/revenue.service.js', () => ({
  recordRevenue: mocks.recordRevenue,
}));

import * as requestService from './request.service.js';

const ADMIN = { userId: 'admin-1', role: 'ADMIN' } as const;
const SUPER_ADMIN = { userId: 'super-1', role: 'SUPER_ADMIN' } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.insuranceRequestRepository.count.mockResolvedValue(0);
  mocks.revenueEntry.findFirst.mockResolvedValue(null);
  mocks.recordRevenue.mockResolvedValue({ id: 'rev-1' });
});

describe('request.service row-level scoping', () => {
  it('getAllRequests scopes non-SUPER_ADMIN principals to their own or unassigned requests', async () => {
    mocks.insuranceRequestRepository.findManyWithRelations.mockResolvedValue([]);

    await requestService.getAllRequests({ page: 1, limit: 20 } as any, ADMIN);

    const callArgs = mocks.insuranceRequestRepository.findManyWithRelations.mock.calls[0][0];
    expect(callArgs.where).toEqual({
      OR: [{ assignedToId: ADMIN.userId }, { assignedToId: null }],
    });
  });

  it('getAllRequests does not scope SUPER_ADMIN principals', async () => {
    mocks.insuranceRequestRepository.findManyWithRelations.mockResolvedValue([]);

    await requestService.getAllRequests({ page: 1, limit: 20 } as any, SUPER_ADMIN);

    const callArgs = mocks.insuranceRequestRepository.findManyWithRelations.mock.calls[0][0];
    expect(callArgs.where).toEqual({});
  });

  // Regression test for the row-level-scoping bypass found in the platform
  // infrastructure audit: getRequestStats() previously ran unscoped counts,
  // leaking platform-wide request volume to any non-SUPER_ADMIN principal with
  // the `leads` permission.
  it('getRequestStats scopes every count to the requesting principal', async () => {
    await requestService.getRequestStats(ADMIN);

    // total + one per LeadStatus (5 original + QUOTED/WON/LOST from W4).
    expect(mocks.insuranceRequestRepository.count).toHaveBeenCalledTimes(9);
    for (const call of mocks.insuranceRequestRepository.count.mock.calls) {
      const where = call[0].where;
      expect(where.OR).toEqual([{ assignedToId: ADMIN.userId }, { assignedToId: null }]);
    }
  });

  it('getRequestStats does not scope SUPER_ADMIN principals', async () => {
    await requestService.getRequestStats(SUPER_ADMIN);

    for (const call of mocks.insuranceRequestRepository.count.mock.calls) {
      expect(call[0].where.OR).toBeUndefined();
    }
  });

  it('assignRequest rejects assignment to a nonexistent user', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ id: 'req-1' });
    mocks.userRepository.findUnique.mockResolvedValue(null);

    await expect(requestService.assignRequest('req-1', 'ghost-user', SUPER_ADMIN)).rejects.toThrow('Assignee not found');
    expect(mocks.insuranceRequestRepository.assign).not.toHaveBeenCalled();
  });

  it('assignRequest rejects assignment to a deactivated user', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ id: 'req-1' });
    mocks.userRepository.findUnique.mockResolvedValue({ id: 'user-2', deletedAt: new Date() });

    await expect(requestService.assignRequest('req-1', 'user-2', SUPER_ADMIN)).rejects.toThrow('Assignee not found');
    expect(mocks.insuranceRequestRepository.assign).not.toHaveBeenCalled();
  });

  it('assignRequest succeeds for an active user', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ id: 'req-1' });
    mocks.userRepository.findUnique.mockResolvedValue({ id: 'user-2', deletedAt: null });
    mocks.insuranceRequestRepository.assign.mockResolvedValue({ id: 'req-1', assignedToId: 'user-2' });

    await requestService.assignRequest('req-1', 'user-2', SUPER_ADMIN);
    expect(mocks.insuranceRequestRepository.assign).toHaveBeenCalledWith('req-1', 'user-2');
  });

  it('assignRequest allows clearing the assignment without a user lookup', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ id: 'req-1' });
    mocks.insuranceRequestRepository.assign.mockResolvedValue({ id: 'req-1', assignedToId: null });

    await requestService.assignRequest('req-1', null, SUPER_ADMIN);
    expect(mocks.userRepository.findUnique).not.toHaveBeenCalled();
    expect(mocks.insuranceRequestRepository.assign).toHaveBeenCalledWith('req-1', null);
  });

  it('getRequestById scopes the lookup and 404s outside the scope', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue(null);

    await expect(requestService.getRequestById('req-1', ADMIN)).rejects.toThrow('Request not found');

    const where = mocks.insuranceRequestRepository.findFirstWithRelations.mock.calls[0][0];
    expect(where).toEqual({
      id: 'req-1',
      OR: [{ assignedToId: ADMIN.userId }, { assignedToId: null }],
    });
  });
});

/**
 * Searching must narrow a scoped list, never widen it.
 *
 * Both conditions are an OR: the scope is "mine or unassigned", the search is
 * "matches any of these columns". Merged into one object the second would
 * overwrite the first, and an admin searching a tracking code would read a
 * colleague's request. They have to be ANDed.
 */
describe('request.service search', () => {
  it('requires the scope and the search to both hold', async () => {
    mocks.insuranceRequestRepository.findManyWithRelations.mockResolvedValue([]);

    await requestService.getAllRequests({ page: 1, limit: 20, search: 'CTG-42' } as any, ADMIN);

    const { where } = mocks.insuranceRequestRepository.findManyWithRelations.mock.calls[0][0];
    expect(where).toEqual({
      AND: [
        { OR: [{ assignedToId: ADMIN.userId }, { assignedToId: null }] },
        {
          OR: [
            { trackingCode: { contains: 'CTG-42', mode: 'insensitive' } },
            { fullName: { contains: 'CTG-42', mode: 'insensitive' } },
            { phoneNumber: { contains: 'CTG-42', mode: 'insensitive' } },
          ],
        },
      ],
    });
  });

  it('counts the same rows it lists', async () => {
    mocks.insuranceRequestRepository.findManyWithRelations.mockResolvedValue([]);

    await requestService.getAllRequests({ page: 1, limit: 20, search: 'ali' } as any, ADMIN);

    const listed = mocks.insuranceRequestRepository.findManyWithRelations.mock.calls[0][0].where;
    const counted = mocks.insuranceRequestRepository.count.mock.calls[0][0].where;
    expect(counted).toEqual(listed);
  });

  it('leaves the scope alone when nothing was searched for', async () => {
    mocks.insuranceRequestRepository.findManyWithRelations.mockResolvedValue([]);

    await requestService.getAllRequests({ page: 1, limit: 20, search: '  ' } as any, ADMIN);

    const { where } = mocks.insuranceRequestRepository.findManyWithRelations.mock.calls[0][0];
    expect(where).toEqual({ OR: [{ assignedToId: ADMIN.userId }, { assignedToId: null }] });
  });
});

/**
 * The W4 pipeline transitions.
 *
 * Deliberately not a state machine — any status may follow any status — so
 * what is worth pinning down is the small set of rules that protect the
 * reports: WON must carry money, every real transition stamps its clock, and
 * re-sending the status a lead already has restarts nothing.
 */
describe('request.service pipeline transitions (W4)', () => {
  const LEAD = {
    id: 'req-1',
    status: 'IN_PROGRESS',
    trackingCode: 'INS-123',
    businessId: null,
    premiumAmount: null,
    commissionAmount: null,
  };

  beforeEach(() => {
    mocks.insuranceRequestRepository.updateStatus.mockResolvedValue({ id: 'req-1' });
  });

  it('QUOTED may carry a premium, and stamps statusChangedAt', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await requestService.updateRequestStatus(
      'req-1',
      { status: 'QUOTED', premiumAmount: 5_000_000n },
      SUPER_ADMIN,
    );

    const [id, status, data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect(id).toBe('req-1');
    expect(status).toBe('QUOTED');
    expect(data.premiumAmount).toBe(5_000_000n);
    expect(data.statusChangedAt).toBeInstanceOf(Date);
  });

  it('QUOTED without a premium is allowed — the number may come later', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await requestService.updateRequestStatus('req-1', { status: 'QUOTED' }, SUPER_ADMIN);

    const [, , data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect('premiumAmount' in data).toBe(false);
  });

  it('refuses WON when neither the body nor the row carries premium and commission', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await expect(
      requestService.updateRequestStatus('req-1', { status: 'WON', premiumAmount: 1_000n }, SUPER_ADMIN),
    ).rejects.toThrow();
    expect(mocks.insuranceRequestRepository.updateStatus).not.toHaveBeenCalled();
  });

  it('WON records premium, commission, expiry, and restarts the renewal counter', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });
    const expires = new Date('2027-11-01T00:00:00Z');

    await requestService.updateRequestStatus(
      'req-1',
      {
        status: 'WON',
        premiumAmount: 12_000_000n,
        commissionAmount: 1_200_000n,
        policyExpiresAt: expires,
      },
      SUPER_ADMIN,
    );

    const [, status, data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect(status).toBe('WON');
    expect(data).toMatchObject({
      premiumAmount: 12_000_000n,
      commissionAmount: 1_200_000n,
      policyExpiresAt: expires,
      // A new policy owns a fresh 30/14/3 reminder cycle.
      renewalRemindersSent: 0,
    });
    expect(data.statusChangedAt).toBeInstanceOf(Date);
  });

  it('WON reuses a premium already recorded at QUOTED', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({
      ...LEAD,
      status: 'QUOTED',
      premiumAmount: 9_000_000n,
    });

    await requestService.updateRequestStatus(
      'req-1',
      { status: 'WON', commissionAmount: 900_000n },
      SUPER_ADMIN,
    );

    const [, , data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect(data.premiumAmount).toBe(9_000_000n);
    expect(data.commissionAmount).toBe(900_000n);
  });

  it('WON hands the commission to finance exactly once (W5 handoff)', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await requestService.updateRequestStatus(
      'req-1',
      { status: 'WON', premiumAmount: 12_000_000n, commissionAmount: 1_200_000n },
      SUPER_ADMIN,
    );

    expect(mocks.recordRevenue).toHaveBeenCalledTimes(1);
    expect(mocks.recordRevenue).toHaveBeenCalledWith(
      expect.objectContaining({
        stream: 'INSURANCE_COMMISSION',
        amount: 1_200_000n,
        source: 'insurance:INS-123',
        createdById: SUPER_ADMIN.userId,
      }),
    );
  });

  it('WON does not double-record revenue when the handoff already ran', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });
    mocks.revenueEntry.findFirst.mockResolvedValue({ id: 'rev-existing' });

    await requestService.updateRequestStatus(
      'req-1',
      { status: 'WON', premiumAmount: 12_000_000n, commissionAmount: 1_200_000n },
      SUPER_ADMIN,
    );

    expect(mocks.recordRevenue).not.toHaveBeenCalled();
  });

  it('LOST records no revenue', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await requestService.updateRequestStatus('req-1', { status: 'LOST' }, SUPER_ADMIN);

    expect(mocks.recordRevenue).not.toHaveBeenCalled();
  });

  it('LOST only stamps the transition — no money involved', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({ ...LEAD });

    await requestService.updateRequestStatus('req-1', { status: 'LOST' }, SUPER_ADMIN);

    const [, status, data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect(status).toBe('LOST');
    expect(data.statusChangedAt).toBeInstanceOf(Date);
    expect('premiumAmount' in data).toBe(false);
    expect('commissionAmount' in data).toBe(false);
  });

  it('re-sending the current status changes nothing and restarts no clock', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue({
      ...LEAD,
      status: 'CONTACTED',
    });

    await requestService.updateRequestStatus('req-1', { status: 'CONTACTED' }, SUPER_ADMIN);

    const [, , data] = mocks.insuranceRequestRepository.updateStatus.mock.calls[0];
    expect('statusChangedAt' in data).toBe(false);
  });

  it('scopes the transition lookup like every other action', async () => {
    mocks.insuranceRequestRepository.findFirstWithRelations.mockResolvedValue(null);

    await expect(
      requestService.updateRequestStatus('req-1', { status: 'LOST' }, ADMIN),
    ).rejects.toThrow('Request not found');

    const where = mocks.insuranceRequestRepository.findFirstWithRelations.mock.calls[0][0];
    expect(where).toEqual({
      id: 'req-1',
      OR: [{ assignedToId: ADMIN.userId }, { assignedToId: null }],
    });
  });
});
