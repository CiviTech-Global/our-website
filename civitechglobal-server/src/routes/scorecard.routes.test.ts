// Before anything captures process.env; see trademaster.routes.test.ts.
import 'dotenv/config';

import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * GET /api/v1/admin/scorecard (W8), through the real app and the real
 * database. Pinned here: the analytics permission gates it (401 anonymous,
 * 403 without), a malformed week is the validator's 400, a week with no
 * snapshot is computed live with the documented payload shape, and a week
 * with a snapshot is served frozen from it.
 *
 * Weeks are picked far in the future so no other suite's rows (or a
 * developer's data) can leak into the assertions.
 */

// Routing and the auth gate are under test, not the limiter's store — the
// same mock business.routes.test.ts explains.
vi.mock('../config/redis.js', () => ({
  redis: {
    call: vi.fn(async () => {
      throw new Error('no redis in tests');
    }),
  },
  pingRedis: vi.fn(async () => {}),
  disconnectRedis: vi.fn(async () => {}),
}));

const { prisma } = await import('../config/database.js');
const { generateAccessToken } = await import('../utils/jwt.js');
const { emailLookupHash } = await import('../services/auth.service.js');
const { resolveScorecardWeek } = await import('../services/scorecard.service.js');

const RUN = randomUUID().slice(0, 8);
const userIds: string[] = [];
const snapshotIds: string[] = [];

/** Far-future weeks nobody else's rows can fall into. */
const LIVE_WEEK = '2091-06-05';
const SNAPSHOT_WEEK = '2092-06-05';

async function makeUser(tag: string, options: { role?: 'ADMIN' | 'USER'; permissions?: string[] } = {}) {
  const email = `scorecard-${RUN}-${tag}@test.invalid`;
  const user = await prisma.user.create({
    data: {
      email,
      emailHash: emailLookupHash(email),
      password: 'x',
      firstName: 'S',
      lastName: 'C',
      username: `scorecard${RUN}${tag}`,
      role: options.role ?? 'USER',
      permissions: options.permissions ?? [],
    },
    select: { id: true, role: true, permissions: true, tokenVersion: true },
  });
  userIds.push(user.id);
  return {
    ...user,
    token: generateAccessToken({
      userId: user.id,
      role: user.role,
      permissions: user.permissions,
      tokenVersion: user.tokenVersion,
    }),
  };
}

async function app() {
  const { createApp } = await import('../app.js');
  return createApp();
}

beforeEach(() => {
  vi.resetModules();
});

afterAll(async () => {
  await prisma.scorecardSnapshot.deleteMany({ where: { id: { in: snapshotIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe('GET /api/v1/admin/scorecard', () => {
  it('requires a token — 401, not a routing 404', async () => {
    const application = await app();
    const res = await request(application).get('/api/v1/admin/scorecard');
    expect(res.status).toBe(401);
  });

  it('refuses a caller without the analytics permission', async () => {
    const member = await makeUser('none');
    const application = await app();
    const res = await request(application)
      .get('/api/v1/admin/scorecard')
      .set('Authorization', `Bearer ${member.token}`);
    expect(res.status).toBe(403);
  });

  it('refuses a malformed week with the validator’s 400', async () => {
    const staff = await makeUser('bad', { role: 'ADMIN', permissions: ['analytics'] });
    const application = await app();
    for (const week of ['notadate', '2026-11', '18-11-2026']) {
      const res = await request(application)
        .get('/api/v1/admin/scorecard')
        .query({ week })
        .set('Authorization', `Bearer ${staff.token}`);
      expect(res.status, week).toBe(400);
    }
  });

  it('computes an unsnapshotted week live, with the documented shape', async () => {
    const staff = await makeUser('live', { role: 'ADMIN', permissions: ['analytics'] });
    const application = await app();

    const res = await request(application)
      .get('/api/v1/admin/scorecard')
      .query({ week: LIVE_WEEK })
      .set('Authorization', `Bearer ${staff.token}`);

    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data.source).toBe('live');

    const expected = resolveScorecardWeek(LIVE_WEEK);
    expect(data.week.start).toBe(expected.start.toISOString());
    expect(data.week.end).toBe(expected.end.toISOString());

    // The section keys the screens render generically.
    expect(Object.keys(data.numbers).sort()).toEqual([
      'businesses',
      'crossSell',
      'insurance',
      'money',
      'plans',
      'service',
      'software',
      'users',
    ]);
    // An empty far-future week: true zeros stay zero, uncomputable is null.
    expect(data.numbers.businesses.newThisWeek).toBe(0);
    expect(data.numbers.insurance.closeRate).toBeNull();
    expect(data.numbers.money.totalRevenueIrt).toBe('0');
    expect(data.numbers.money.revenuePerActiveBusinessIrt).toBeNull();
    expect(Object.keys(data.numbers.money.revenueByStreamIrt)).toHaveLength(8);
    expect(Array.isArray(data.snapshots)).toBe(true);
  });

  it('serves the frozen snapshot for a week that has one', async () => {
    const staff = await makeUser('snap', { role: 'ADMIN', permissions: ['analytics'] });
    const range = resolveScorecardWeek(SNAPSHOT_WEEK);
    const frozen = { marker: `frozen-${RUN}` };
    const snapshot = await prisma.scorecardSnapshot.create({
      data: { weekStart: range.start, numbers: frozen },
    });
    snapshotIds.push(snapshot.id);

    const application = await app();
    const res = await request(application)
      .get('/api/v1/admin/scorecard')
      .query({ week: SNAPSHOT_WEEK })
      .set('Authorization', `Bearer ${staff.token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.source).toBe('snapshot');
    expect(res.body.data.numbers).toEqual(frozen);
    expect(res.body.data.week.start).toBe(range.start.toISOString());
    // The week shows up in the navigation list.
    const weeks = (res.body.data.snapshots as Array<{ weekStart: string }>).map((row) => row.weekStart);
    expect(weeks).toContain(range.start.toISOString());
  });
});
