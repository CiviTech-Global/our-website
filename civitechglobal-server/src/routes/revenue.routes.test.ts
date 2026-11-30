// Before anything captures process.env; see trademaster.routes.test.ts.
import 'dotenv/config';

import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The staff revenue record: the service rules and the endpoints, through the
 * real app and the real database.
 *
 * Pinned here: the billing permission gates every route (401 anonymous, 403
 * without the permission), the validator refuses a bad entry before the
 * service runs, a manual entry lands and shows up in the filtered list with
 * its totals, and the trial-balance endpoint answers with balanced books.
 *
 * List assertions use a far-future occurredAt window so rows other suites or
 * a developer's data created can never leak into the totals.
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
const { recordRevenue, listRevenue } = await import('../services/revenue/revenue.service.js');

const RUN = randomUUID().slice(0, 8);
const userIds: string[] = [];
const entryIds: string[] = [];

/**
 * One far-future year per test, so one test's rows can never leak into
 * another's totals (cleanup only runs after the whole file).
 */
const windowFor = (year: number) => ({
  from: `${year}-01-01`,
  to: `${year}-12-31`,
  occurred: new Date(`${year}-06-01T00:00:00Z`),
});

async function makeUser(tag: string, options: { role?: 'ADMIN' | 'USER'; permissions?: string[] } = {}) {
  const email = `revenue-${RUN}-${tag}@test.invalid`;
  const user = await prisma.user.create({
    data: {
      email,
      emailHash: emailLookupHash(email),
      password: 'x',
      firstName: 'R',
      lastName: 'V',
      username: `revenue${RUN}${tag}`,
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
  await prisma.revenueEntry.deleteMany({ where: { id: { in: entryIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe('recordRevenue', () => {
  it('records a manual entry and stringifies the amount', async () => {
    const staff = await makeUser('svc');
    const entry = await recordRevenue({
      stream: 'INSURANCE_COMMISSION',
      amount: 33_000n,
      source: 'manual',
      description: `بیمه ${RUN}`,
      occurredAt: windowFor(2091).occurred,
      createdById: staff.id,
    });
    entryIds.push(entry.id);

    expect(entry.amount).toBe('33000');
    expect(entry.stream).toBe('INSURANCE_COMMISSION');
  });

  it('refuses a non-positive amount before touching the database', async () => {
    await expect(recordRevenue({ stream: 'SOFTWARE', amount: 0n, source: 'manual' })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('refuses a business or user that does not exist', async () => {
    await expect(
      recordRevenue({ stream: 'SOFTWARE', amount: 1n, source: 'manual', businessId: 'missing' }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(
      recordRevenue({ stream: 'SOFTWARE', amount: 1n, source: 'manual', userId: 'missing' }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('lists with filters and reports totals that match the rows', async () => {
    const staff = await makeUser('lst');
    const window = windowFor(2092);
    const a = await recordRevenue({
      stream: 'SOFTWARE',
      amount: 100n,
      source: 'manual',
      occurredAt: window.occurred,
      createdById: staff.id,
    });
    const b = await recordRevenue({
      stream: 'BOOST',
      amount: 40n,
      source: 'manual',
      occurredAt: window.occurred,
      createdById: staff.id,
    });
    entryIds.push(a.id, b.id);

    const all = await listRevenue({
      page: 1,
      pageSize: 20,
      from: new Date(window.from),
      to: new Date(window.to),
    });
    expect(all.total).toBe(2);
    expect(all.totals.amount).toBe('140');
    expect(Object.fromEntries(all.totals.byStream.map((row) => [row.stream, row.amount]))).toEqual({
      SOFTWARE: '100',
      BOOST: '40',
    });

    const softwareOnly = await listRevenue({
      page: 1,
      pageSize: 20,
      stream: 'SOFTWARE',
      from: new Date(window.from),
      to: new Date(window.to),
    });
    expect(softwareOnly.total).toBe(1);
    expect(softwareOnly.totals.amount).toBe('100');
  });
});

describe('the staff endpoints', () => {
  const STAFF_ROUTES: Array<[string, string]> = [
    ['post', '/api/v1/billing/admin/revenue'],
    ['get', '/api/v1/billing/admin/revenue'],
    ['get', '/api/v1/billing/admin/ledger/trial-balance'],
  ];

  it('requires a token on every route — 401, not a routing 404', async () => {
    const application = await app();
    for (const [method, url] of STAFF_ROUTES) {
      const res =
        method === 'get' ? await request(application).get(url) : await request(application).post(url).send({});
      expect(res.status, `${method} ${url}`).toBe(401);
    }
  });

  it('refuses a member without the billing permission', async () => {
    const member = await makeUser('nobill');
    const application = await app();
    for (const [method, url] of STAFF_ROUTES) {
      const pending =
        method === 'get'
          ? request(application).get(url)
          : request(application).post(url).send({ stream: 'SOFTWARE', amount: '1000' });
      const res = await pending.set('Authorization', `Bearer ${member.token}`);
      expect(res.status, `${method} ${url}`).toBe(403);
    }
  });

  it('refuses an invalid entry with the validator’s 400', async () => {
    const staff = await makeUser('bad', { role: 'ADMIN', permissions: ['billing'] });
    const application = await app();
    const res = await request(application)
      .post('/api/v1/billing/admin/revenue')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({ stream: 'NOT_A_STREAM', amount: '-5' });
    expect(res.status).toBe(400);
  });

  it('records an entry and returns it in the filtered list with totals', async () => {
    const staff = await makeUser('ok', { role: 'ADMIN', permissions: ['billing'] });
    const application = await app();
    const window = windowFor(2093);

    const created = await request(application)
      .post('/api/v1/billing/admin/revenue')
      .set('Authorization', `Bearer ${staff.token}`)
      .send({
        stream: 'INSURANCE_COMMISSION',
        amount: '217000',
        description: `کمیسیون بیمه ${RUN}`,
        occurredAt: window.occurred.toISOString(),
      });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ stream: 'INSURANCE_COMMISSION', amount: '217000' });
    entryIds.push(created.body.data.id as string);

    const list = await request(application)
      .get('/api/v1/billing/admin/revenue')
      .query({ stream: 'INSURANCE_COMMISSION', from: window.from, to: window.to })
      .set('Authorization', `Bearer ${staff.token}`);
    expect(list.status).toBe(200);
    expect(list.body.data.total).toBe(1);
    expect(list.body.data.totals.amount).toBe('217000');
    expect(list.body.data.items[0]).toMatchObject({ amount: '217000', recordedBy: 'R V' });
  });

  it('answers the trial balance with balanced books', async () => {
    const staff = await makeUser('tb', { role: 'ADMIN', permissions: ['billing'] });
    const application = await app();
    const res = await request(application)
      .get('/api/v1/billing/admin/ledger/trial-balance')
      .set('Authorization', `Bearer ${staff.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.balanced).toBe(true);
    expect(res.body.data.totalDebits).toBe(res.body.data.totalCredits);
    expect(Array.isArray(res.body.data.accounts)).toBe(true);
  });
});
