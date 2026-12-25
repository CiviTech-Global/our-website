import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Payments whose buyer never came back. What matters: a paid one is settled
 * through the ordinary confirm path, somebody still on the gateway's page is
 * left alone, and one bad answer does not stop the rest.
 */

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(async (_args: unknown): Promise<unknown[]> => []),
  inspect: vi.fn(async (_reference: string): Promise<string> => 'OPEN'),
  confirm: vi.fn(async (_reference: string) => ({ status: 'SUCCEEDED' })),
}));

vi.mock('../../config/database.js', () => ({ prisma: { paymentIntent: { findMany: mocks.findMany } } }));
vi.mock('../../config/logger.js', () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../../services/payment/index.js', () => ({ driverByName: () => ({ inspect: mocks.inspect }) }));
vi.mock('../../services/payment/confirmation.service.js', () => ({ confirmByReference: mocks.confirm }));

const { sweepStalePendingPayments, STALE_AFTER_MINUTES, ABANDONED_AFTER_MINUTES } = await import('./stale-payments.js');

const open = (reference: string, minutes: number) => ({
  reference,
  driver: 'zibal',
  createdAt: new Date(Date.now() - minutes * 60_000),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.inspect.mockResolvedValue('OPEN');
  mocks.confirm.mockResolvedValue({ status: 'SUCCEEDED' });
});

describe('sweepStalePendingPayments', () => {
  it('looks only at open gateway payments whose buyer has had time to return', async () => {
    const before = Date.now();
    mocks.findMany.mockResolvedValue([]);
    await sweepStalePendingPayments();
    const { where } = mocks.findMany.mock.calls[0]![0] as { where: { createdAt: { lt: Date } } };
    expect(where).toMatchObject({ status: 'PENDING', driver: 'zibal' });
    expect(Math.abs(where.createdAt.lt.getTime() - (before - STALE_AFTER_MINUTES * 60_000))).toBeLessThan(1000);
  });

  it('settles one that was paid, and leaves one still being paid', async () => {
    mocks.findMany.mockResolvedValue([open('1', 10), open('2', 10)]);
    mocks.inspect.mockImplementation(async (reference) => (reference === '1' ? 'PAID' : 'OPEN'));
    await expect(sweepStalePendingPayments()).resolves.toEqual({ checked: 2, confirmed: 1 });
    expect(mocks.confirm.mock.calls).toEqual([['1']]);
  });

  it('closes one nobody is coming back to, by asking the gateway for its final word', async () => {
    mocks.findMany.mockResolvedValue([open('1', ABANDONED_AFTER_MINUTES + 1)]);
    mocks.confirm.mockResolvedValue({ status: 'FAILED' });
    await expect(sweepStalePendingPayments()).resolves.toEqual({ checked: 1, confirmed: 0 });
    expect(mocks.confirm).toHaveBeenCalledOnce();
  });

  it('carries on past one bad answer, and stops when the gateway is down', async () => {
    mocks.findMany.mockResolvedValue(['1', '2', '3', '4', '5', '6'].map((id) => open(id, 10)));
    mocks.inspect.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce('PAID').mockRejectedValue(new Error('timeout'));
    await expect(sweepStalePendingPayments()).resolves.toEqual({ checked: 6, confirmed: 1 });
    expect(mocks.inspect).toHaveBeenCalledTimes(5);
  });
});
