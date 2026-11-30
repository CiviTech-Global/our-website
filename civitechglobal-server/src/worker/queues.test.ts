import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The enqueue helpers' contract with the rest of the codebase: a boolean that
 * says "on the queue" or "send it yourself", so no call site ever has to
 * choose between a queue outage and a lost message. BullMQ is mocked — no
 * Redis is involved.
 */

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  close: vi.fn(async () => {}),
  quit: vi.fn(async () => {}),
  constructed: [] as string[],
  env: { QUEUE_ENABLED: true },
}));

vi.mock('bullmq', () => ({
  Queue: class FakeQueue {
    constructor(public readonly name: string) {
      mocks.constructed.push(name);
    }
    add = mocks.add;
    close = mocks.close;
  },
}));
vi.mock('../config/queue.js', () => ({ createQueueConnection: () => ({ quit: mocks.quit }) }));
vi.mock('../config/env.js', () => ({ env: mocks.env }));
vi.mock('../config/logger.js', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

let queues: typeof import('./queues.js');

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.constructed.length = 0;
  mocks.env.QUEUE_ENABLED = true;
  mocks.add.mockResolvedValue({ id: '1' });
  vi.resetModules();
  queues = await import('./queues.js');
});

describe('enqueueEmail', () => {
  it('puts the message on the mail queue and reports true', async () => {
    const message = { to: 'a@example.com', subject: 's', text: 't' };

    await expect(queues.enqueueEmail(message)).resolves.toBe(true);

    expect(mocks.constructed).toEqual(['mail']);
    expect(mocks.add).toHaveBeenCalledWith('send', message);
  });

  it('reuses one queue per name however many sends arrive', async () => {
    await queues.enqueueEmail({ to: 'a@example.com', subject: 's', text: 't' });
    await queues.enqueueEmail({ to: 'b@example.com', subject: 's', text: 't' });

    expect(mocks.constructed).toEqual(['mail']);
  });
});

describe('enqueueSms', () => {
  it('puts kind, target and tokens on the sms queue', async () => {
    await expect(
      queues.enqueueSms('received', { phone: '09120000000', userId: 'u1' }, { token: 'AB12' }),
    ).resolves.toBe(true);

    expect(mocks.constructed).toEqual(['sms']);
    expect(mocks.add).toHaveBeenCalledWith('send', {
      kind: 'received',
      target: { phone: '09120000000', userId: 'u1' },
      tokens: { token: 'AB12' },
    });
  });
});

describe('the fallback signal', () => {
  it('returns false and never touches BullMQ when QUEUE_ENABLED is off', async () => {
    mocks.env.QUEUE_ENABLED = false;

    await expect(queues.enqueueEmail({ to: 'a@example.com', subject: 's', text: 't' })).resolves.toBe(false);
    await expect(queues.enqueueSms('received', { phone: '09120000000' }, { token: 'AB12' })).resolves.toBe(false);

    expect(mocks.constructed).toEqual([]);
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it('returns false — never throws — when the queue itself fails', async () => {
    // A Redis outage must degrade to the in-request send; a thrown error here
    // would turn "could not queue" into a failed password-reset request.
    mocks.add.mockRejectedValue(new Error('redis gone'));

    await expect(queues.enqueueEmail({ to: 'a@example.com', subject: 's', text: 't' })).resolves.toBe(false);
  });
});

describe('closeQueues', () => {
  it('closes each queue and quits the connection BullMQ will not', async () => {
    await queues.enqueueEmail({ to: 'a@example.com', subject: 's', text: 't' });
    await queues.enqueueSms('received', { phone: '09120000000' }, { token: 'AB12' });

    await queues.closeQueues();

    expect(mocks.close).toHaveBeenCalledTimes(2);
    expect(mocks.quit).toHaveBeenCalledTimes(2);
  });
});
