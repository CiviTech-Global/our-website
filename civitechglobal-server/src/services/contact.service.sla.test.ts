import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The ticket SLA fields (W9): every ticket is born with its 24-hour deadline
 * (the review handoff limit from business-systems/06 §3), the first staff
 * reply stops the clock exactly once, and the inbox can filter by category
 * and by breach.
 */

const mocks = vi.hoisted(() => ({
  create: vi.fn(async () => ({ trackingCode: 'ABCD234567', createdAt: new Date() })),
  findUnique: vi.fn(async (): Promise<Record<string, unknown> | null> => null),
  update: vi.fn(async () => ({})),
  findMany: vi.fn(async () => []),
  count: vi.fn(async () => 0),
  replyCreate: vi.fn(async () => ({ id: 'reply-1' })),
  transaction: vi.fn(),
}));

vi.mock('../config/database.js', () => {
  const prisma = {
    contactMessage: {
      create: mocks.create,
      findUnique: mocks.findUnique,
      update: mocks.update,
      findMany: mocks.findMany,
      count: mocks.count,
    },
    contactReply: { create: mocks.replyCreate },
    $transaction: mocks.transaction,
  };
  return { prisma };
});
vi.mock('./notifications.service.js', () => ({ notifyStaffSafely: vi.fn() }));
vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { submitTicket, reply, listTickets, TICKET_SLA_HOURS } = await import('./contact.service.js');

beforeEach(() => {
  vi.clearAllMocks();
  mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({
    contactReply: { create: mocks.replyCreate },
    contactMessage: { update: mocks.update },
  }));
});

const TICKET = {
  name: 'علی رضایی',
  email: 'ali@example.com',
  message: 'سلام، دربارهٔ بیمهٔ خودرو سؤال داشتم.',
};

describe('submitTicket SLA fields', () => {
  it('stamps the 24-hour deadline on every new ticket', async () => {
    const before = Date.now();
    await submitTicket(TICKET);

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    const slaDueAt = (data.slaDueAt as Date).getTime();
    expect(slaDueAt).toBeGreaterThanOrEqual(before + TICKET_SLA_HOURS * 3600_000);
    expect(slaDueAt).toBeLessThan(Date.now() + TICKET_SLA_HOURS * 3600_000 + 1000);
  });

  it('defaults to GENERAL and no account for an anonymous, uncategorised sender', async () => {
    await submitTicket(TICKET);

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data.category).toBe('GENERAL');
    expect(data.userId).toBeNull();
  });

  it('keeps the sender’s category and account when there are some', async () => {
    await submitTicket({ ...TICKET, category: 'BILLING', userId: 'user-1' });

    const data = (mocks.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data.category).toBe('BILLING');
    expect(data.userId).toBe('user-1');
  });
});

describe('reply and the SLA clock', () => {
  it('sets firstRespondedAt on the first staff reply', async () => {
    mocks.findUnique.mockResolvedValue({ id: 'msg-1', firstRespondedAt: null });

    await reply('msg-1', 'پاسخ شما آماده است.', 'staff-1');

    const data = (mocks.update.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect(data.status).toBe('ANSWERED');
    expect(data.firstRespondedAt).toBeInstanceOf(Date);
  });

  it('never restarts the clock on a later reply', async () => {
    const first = new Date('2026-11-20T10:00:00Z');
    mocks.findUnique.mockResolvedValue({ id: 'msg-1', firstRespondedAt: first });

    await reply('msg-1', 'پاسخ دوم.', 'staff-1');

    const data = (mocks.update.mock.calls[0] as unknown as [{ data: Record<string, unknown> }])[0].data;
    expect('firstRespondedAt' in data).toBe(false);
  });
});

describe('listTickets filters', () => {
  it('filters by category when asked', async () => {
    await listTickets({ page: 1, pageSize: 20, category: 'ABUSE' });

    const where = (mocks.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0].where;
    expect(where.category).toBe('ABUSE');
  });

  it('filters to SLA-breached tickets: deadline passed, still no first reply', async () => {
    const before = Date.now();
    await listTickets({ page: 1, pageSize: 20, breached: true });

    const where = (mocks.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0].where;
    expect(where.firstRespondedAt).toBeNull();
    const sla = where.slaDueAt as { lt: Date };
    expect(sla.lt.getTime()).toBeGreaterThanOrEqual(before);
    expect(sla.lt.getTime()).toBeLessThan(Date.now() + 1000);
  });

  it('adds no SLA conditions when not asked', async () => {
    await listTickets({ page: 1, pageSize: 20 });

    const where = (mocks.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0].where;
    expect('slaDueAt' in where).toBe(false);
    expect('firstRespondedAt' in where).toBe(false);
    expect('category' in where).toBe(false);
  });
});
