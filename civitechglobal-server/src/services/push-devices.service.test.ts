import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Reaching a member's phones and browsers.
 *
 * What matters: browsers are sent to only when that is configured, and a dead
 * subscription is forgotten; a phone asks with a secret of which only the
 * hash is kept, and hears nothing once nobody is signed in on it; a device
 * belongs to one account at a time; and an account keeps a bounded number.
 */

const db = vi.hoisted(() => ({
  device: {
    findMany: vi.fn(async (_args: unknown): Promise<unknown[]> => []),
    findUnique: vi.fn(async (_args: unknown): Promise<unknown> => null),
    upsert: vi.fn(async (_args: unknown) => ({})),
    updateMany: vi.fn(async (_args: unknown) => ({ count: 1 })),
    deleteMany: vi.fn(async (_args: unknown) => ({ count: 0 })),
  },
  notices: vi.fn(async (_args: unknown): Promise<unknown[]> => []),
}));

const push = vi.hoisted(() => ({
  provider: { name: 'none', send: vi.fn(async (_tokens: string[], _message: unknown): Promise<string[]> => []) },
}));

vi.mock('../config/database.js', () => ({
  prisma: { pushDevice: db.device, notification: { findMany: db.notices } },
}));
vi.mock('./push/index.js', () => ({ pushProvider: () => push.provider }));

const { checkNotices, pushToUser, registerDevice, unregisterBrowser, unregisterDevice } = await import(
  './push-devices.service.js'
);

const SECRET = 'ab'.repeat(32);
const HASH = createHash('sha256').update(SECRET).digest('hex');

beforeEach(() => {
  vi.clearAllMocks();
  push.provider.name = 'none';
});

describe('sending to a member', () => {
  it('neither looks up nor sends anything while no provider is configured', async () => {
    await pushToUser('u1', { title: 't', body: 'b' });
    expect(db.device.findMany).not.toHaveBeenCalled();
    expect(push.provider.send).not.toHaveBeenCalled();
  });

  it('reaches only the browsers, and forgets the ones that are gone', async () => {
    push.provider.name = 'webpush';
    db.device.findMany.mockResolvedValueOnce([{ token: 'one' }, { token: 'two' }]);
    push.provider.send.mockResolvedValueOnce(['two']);

    await pushToUser('u1', { title: 't', body: 'b', link: '/inbox' });

    expect(db.device.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', provider: 'webpush' } }),
    );
    expect(push.provider.send).toHaveBeenCalledWith(['one', 'two'], { title: 't', body: 'b', link: '/inbox' });
    expect(db.device.deleteMany).toHaveBeenCalledWith({ where: { provider: 'webpush', token: { in: ['two'] } } });
  });

  it('lets the development console stand in for every provider', async () => {
    push.provider.name = 'console';
    db.device.findMany.mockResolvedValueOnce([{ token: 'one' }]);
    await pushToUser('u1', { title: 't', body: 'b' });
    expect(db.device.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'u1' } }));
  });

  it('sends nothing to a member with no browsers', async () => {
    push.provider.name = 'webpush';
    await pushToUser('u1', { title: 't', body: 'b' });
    expect(push.provider.send).not.toHaveBeenCalled();
  });
});

describe('a phone asking for its notices', () => {
  const device = { id: 'd1', userId: 'u1', user: { deletedAt: null } };
  const since = new Date('2026-12-25T10:00:00.000Z');

  it('is found by the hash of its secret', async () => {
    db.device.findUnique.mockResolvedValueOnce(device);
    await checkNotices(SECRET, since);
    expect(db.device.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { provider_token: { provider: 'poll', token: HASH } } }),
    );
  });

  it('is told to stop once nobody is signed in on it, or the account is closed', async () => {
    expect(await checkNotices(SECRET, since)).toBeNull();
    db.device.findUnique.mockResolvedValueOnce({ ...device, user: { deletedAt: new Date() } });
    expect(await checkNotices(SECRET, since)).toBeNull();
    expect(db.notices).not.toHaveBeenCalled();
  });

  it('only sets its mark the first time', async () => {
    db.device.findUnique.mockResolvedValueOnce(device);
    const answer = await checkNotices(SECRET, null);
    expect(answer!.items).toEqual([]);
    expect(Date.parse(answer!.cursor)).toBeGreaterThan(Date.now() - 5000);
    expect(db.notices).not.toHaveBeenCalled();
  });

  it("gets its own account's unread notices since then, oldest first, and the next mark", async () => {
    db.device.findUnique.mockResolvedValueOnce(device);
    const row = (id: string, at: string) => ({ id, title: id, body: 'b', link: null, createdAt: new Date(at) });
    db.notices.mockResolvedValueOnce([row('n2', '2026-12-25T10:02:00.000Z'), row('n1', '2026-12-25T10:01:00.000Z')]);

    expect(await checkNotices(SECRET, since)).toEqual({
      cursor: '2026-12-25T10:02:00.000Z',
      items: [
        { id: 'n1', title: 'n1', body: 'b', link: null },
        { id: 'n2', title: 'n2', body: 'b', link: null },
      ],
    });
    expect(db.notices).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', readAt: null, createdAt: { gt: since } }, take: 5 }),
    );
  });

  it('keeps its mark when there is nothing new', async () => {
    db.device.findUnique.mockResolvedValueOnce(device);
    expect(await checkNotices(SECRET, since)).toEqual({ cursor: since.toISOString(), items: [] });
  });
});

describe('registering a device', () => {
  it('moves a phone to whoever signs in on it, keeping only the hash', async () => {
    await registerDevice('u2', { provider: 'poll', token: SECRET, platform: 'android' });
    const args = db.device.upsert.mock.calls[0]![0] as { where: unknown; update: { userId: string } };
    expect(args.where).toEqual({ provider_token: { provider: 'poll', token: HASH } });
    expect(args.update.userId).toBe('u2');
    expect(JSON.stringify(args)).not.toContain(SECRET);
  });

  it('keeps at most ten devices, dropping the longest unseen', async () => {
    db.device.findMany.mockResolvedValueOnce([{ id: 'old1' }, { id: 'old2' }]);
    await registerDevice('u1', { provider: 'poll', token: SECRET, platform: 'android' });
    expect(db.device.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' }, orderBy: { lastSeenAt: 'desc' }, skip: 10 }),
    );
    expect(db.device.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['old1', 'old2'] } } });
  });

  it('signs a phone or a browser out only for its own account', async () => {
    await unregisterDevice('u1', SECRET);
    expect(db.device.deleteMany).toHaveBeenLastCalledWith({ where: { userId: 'u1', provider: 'poll', token: HASH } });
    await unregisterBrowser('u1', 'https://fcm.googleapis.com/x');
    expect(db.device.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: 'u1', provider: 'webpush', token: { startsWith: 'https://fcm.googleapis.com/x ' } },
    });
  });
});
