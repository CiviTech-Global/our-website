import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The event recorder's one judgement call: a business that does not exist is
 * dropped silently — no row, no error — because the public route must not be
 * an oracle for which business ids are real.
 */

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(async (): Promise<{ id: string } | null> => ({ id: 'biz-1' })),
  create: vi.fn(async () => ({ id: 'evt-1' })),
}));

vi.mock('../config/database.js', () => ({
  prisma: { business: { findUnique: mocks.findUnique }, businessEvent: { create: mocks.create } },
}));

const { recordPublicEvent } = await import('./business-event.service.js');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findUnique.mockResolvedValue({ id: 'biz-1' });
});

describe('recordPublicEvent', () => {
  it('records the event with the actor when there is one', async () => {
    await recordPublicEvent(
      { businessId: 'biz-1', kind: 'VIEW', subjectType: 'product', subjectId: 'p-1' },
      'user-1',
    );

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data).toEqual({
      businessId: 'biz-1',
      kind: 'VIEW',
      subjectType: 'product',
      subjectId: 'p-1',
      actorUserId: 'user-1',
    });
  });

  it('records anonymously otherwise', async () => {
    await recordPublicEvent({ businessId: 'biz-1', kind: 'CALL' });

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data.actorUserId).toBeNull();
    expect(data.subjectType).toBeNull();
  });

  it('silently drops an event for a business that does not exist', async () => {
    mocks.findUnique.mockResolvedValue(null);

    await expect(recordPublicEvent({ businessId: 'ghost', kind: 'VIEW' })).resolves.toBeUndefined();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
