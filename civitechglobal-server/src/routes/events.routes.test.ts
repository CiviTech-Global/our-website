// Before anything captures process.env; see trademaster.routes.test.ts.
import 'dotenv/config';

import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The public event beacon, through the real app.
 *
 * What is pinned: only VIEW/CALL/CLICK get in (MESSAGE and ORDER belong to
 * the internal producers that actually create messages and orders), the body
 * is validated before the service sees it, the route sits behind its rate
 * limiter, and a well-formed event is acknowledged with a bare 204 that
 * reveals nothing — whatever the business id.
 */

const mocks = vi.hoisted(() => ({
  recordPublicEvent: vi.fn(async () => {}),
  limiterHit: vi.fn(),
}));

vi.mock('../services/business-event.service.js', () => ({
  recordPublicEvent: mocks.recordPublicEvent,
}));

// Wrap the real limiter export with a spy, so the test proves the route is
// wired behind it without needing a live Redis to observe counting.
vi.mock('../middleware/rateLimit.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/rateLimit.js')>();
  return {
    ...actual,
    publicEventRateLimiter: (
      req: import('express').Request,
      res: import('express').Response,
      next: import('express').NextFunction,
    ) => {
      mocks.limiterHit();
      next();
    },
  };
});

// What site.routes.test.ts says about Redis applies here too: routing and
// validation are under test, not the limiters' store.
vi.mock('../config/redis.js', () => ({
  redis: {
    call: vi.fn(async () => {
      throw new Error('no redis in tests');
    }),
  },
  pingRedis: vi.fn(async () => {}),
  disconnectRedis: vi.fn(async () => {}),
}));

async function app() {
  vi.resetModules();
  const { createApp } = await import('../app.js');
  return createApp();
}

const original = { ...process.env };

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

afterEach(() => {
  process.env = { ...original };
});

describe('POST /api/v1/events', () => {
  it.each(['VIEW', 'CALL', 'CLICK'] as const)('accepts a %s event with 204 and no body', async (kind) => {
    const application = await app();

    const res = await request(application)
      .post('/api/v1/events')
      .send({ businessId: 'biz-1', kind, subjectType: 'product', subjectId: 'p-1' });

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(mocks.recordPublicEvent).toHaveBeenCalledWith(
      { businessId: 'biz-1', kind, subjectType: 'product', subjectId: 'p-1' },
      undefined,
    );
  });

  it.each(['MESSAGE', 'ORDER'] as const)('rejects the reserved kind %s', async (kind) => {
    const application = await app();

    const res = await request(application).post('/api/v1/events').send({ businessId: 'biz-1', kind });

    expect(res.status).toBe(400);
    expect(mocks.recordPublicEvent).not.toHaveBeenCalled();
  });

  it('rejects a body without a businessId', async () => {
    const application = await app();

    const res = await request(application).post('/api/v1/events').send({ kind: 'VIEW' });

    expect(res.status).toBe(400);
    expect(mocks.recordPublicEvent).not.toHaveBeenCalled();
  });

  it('passes through the public event rate limiter', async () => {
    const application = await app();

    await request(application).post('/api/v1/events').send({ businessId: 'biz-1', kind: 'VIEW' });

    expect(mocks.limiterHit).toHaveBeenCalledOnce();
  });

  it('answers an unknown business exactly like a known one', async () => {
    // The drop itself lives in business-event.service (see its own suite);
    // what the route must guarantee is that the answer is indistinguishable.
    mocks.recordPublicEvent.mockResolvedValue(undefined);
    const application = await app();

    const res = await request(application)
      .post('/api/v1/events')
      .send({ businessId: 'no-such-business', kind: 'VIEW' });

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
  });
});
