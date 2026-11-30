// Before anything captures process.env; see trademaster.routes.test.ts.
import 'dotenv/config';

import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The staff business-overview endpoints, through the real app.
 *
 * Everything here reads or writes one merchant's whole footprint, so the
 * thing to pin is that every route refuses an anonymous caller with 401 —
 * and that the 401 comes from the auth gate, not from the route not existing.
 * The service behind it has its own suite (business-overview.service.test.ts).
 */

vi.mock('../services/business-overview.service.js', () => ({
  getBusinessOverview: vi.fn(async (businessId: string) => ({
    business: { id: businessId },
    members: [],
    modules: {
      jobPosts: { count: 0, recent: [] },
      freelanceProjects: { count: 0, recent: [] },
      insuranceRequests: { count: 0, recent: [] },
      projectRequests: { count: 0, recent: [] },
      consultationRequests: { count: 0, recent: [] },
      services: { count: 0, recent: [] },
      contactMessages: { count: 0, recent: [] },
      companies: { count: 0, recent: [] },
    },
  })),
  listMembers: vi.fn(async () => []),
  addMember: vi.fn(async (_businessId: string, userId: string, role: string) => ({ id: 'm1', userId, role })),
  removeMember: vi.fn(async () => ({ ok: true })),
}));

// What site.routes.test.ts says about Redis applies here too: routing and the
// auth gate are under test, not the limiter's store.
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
});

afterEach(() => {
  process.env = { ...original };
});

const STAFF_ROUTES: Array<[string, string]> = [
  ['get', '/api/v1/businesses/admin/b1/overview'],
  ['get', '/api/v1/businesses/admin/b1/members'],
  ['post', '/api/v1/businesses/admin/b1/members'],
  ['delete', '/api/v1/businesses/admin/b1/members/u1'],
];

describe('the business overview endpoints', () => {
  it('requires a token on every route', async () => {
    const application = await app();

    for (const [method, url] of STAFF_ROUTES) {
      const pending =
        method === 'get'
          ? request(application).get(url)
          : method === 'post'
            ? request(application).post(url).send({})
            : request(application).delete(url);
      const res = await pending;

      // 401, and specifically not 404 — which would mean the routes are
      // simply not mounted and the gate is untested.
      expect(res.status, `${method} ${url}`).toBe(401);
      expect(/^Cannot /.test((res.body as { message?: string }).message ?? '')).toBe(false);
    }
  });
});
