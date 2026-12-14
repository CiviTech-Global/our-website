import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../middleware/errorHandler.js';

/**
 * The boundary itself, pinned from both sides.
 *
 * Identity verification is asked of selling — opening a shop, listing a
 * product, a service or a book, bidding, saving a consulting profile — and
 * of nothing else. Buying, hiring (posting a vacancy), applying for a job,
 * posting a project, signing an NDA and creating a company page must never
 * meet the gate.
 *
 * `assertVerified` is mocked to throw, so a call site that still asks for
 * identity fails loudly here instead of quietly passing.
 */
const mocks = vi.hoisted(() => {
  // What every unstubbed prisma call answers, by method name: reads find
  // nothing, writes succeed. Individual tests stub what they care about.
  const defaults: Record<string, unknown> = {
    findUnique: null,
    findFirst: null,
    findMany: [],
    count: 0,
    create: { id: 'record-1' },
    createMany: { count: 0 },
    update: { id: 'record-1' },
    updateMany: { count: 0 },
    deleteMany: { count: 0 },
    upsert: { id: 'record-1' },
  };

  // A fresh set of model mocks per test, so a stub cannot leak into the next.
  let models = new Map<string, Record<string, ReturnType<typeof vi.fn>>>();

  const prisma = new Proxy({} as Record<string, unknown>, {
    get(_target, model) {
      if (typeof model !== 'string') return undefined;
      if (!models.has(model)) models.set(model, {});
      const entry = models.get(model)!;
      return new Proxy(entry, {
        get(_t, method) {
          if (typeof method !== 'string') return undefined;
          if (!(method in entry)) entry[method] = vi.fn(async () => defaults[method] ?? null);
          return entry[method];
        },
      });
    },
  });

  return {
    // Typed loosely on purpose: every model answers through the proxy, and
    // each test stubs the handful of calls it cares about.
    prisma: prisma as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>,
    freshPrisma: () => {
      models = new Map();
    },
    assertVerified: vi.fn(),
    assertMarketplaceAllowed: vi.fn(async () => {}),
    notifySafely: vi.fn(),
  };
});

vi.mock('../config/database.js', () => ({ prisma: mocks.prisma }));
vi.mock('./verification.service.js', () => ({
  assertVerified: mocks.assertVerified,
  assertMarketplaceAllowed: mocks.assertMarketplaceAllowed,
}));
vi.mock('./notifications.service.js', () => ({
  notifySafely: mocks.notifySafely,
  notifyStaffSafely: vi.fn(),
  notifyRole: vi.fn(),
}));
vi.mock('./attachment.service.js', () => ({
  IMAGE_EXTENSIONS: ['png', 'jpg', 'webp'],
  RESUME_EXTENSIONS: ['pdf', 'docx'],
  storeFiles: vi.fn(async () => []),
  removeFile: vi.fn(async () => {}),
}));
vi.mock('./insurance-request.service.js', () => ({
  generateTrackingCode: () => 'TEST12345',
  isUniqueViolation: () => false,
}));
vi.mock('./profile.service.js', () => ({
  authorProfileSummary: vi.fn(async () => ({ username: 'someone', headline: null, verified: true })),
  authorProfileSummaries: vi.fn(async () => new Map()),
}));
// Plan limits have their own suite (billing/*.test.ts); here they always allow.
vi.mock('./billing/gates.js', () => ({
  assertRoomFor: vi.fn(async () => undefined),
  chargeUser: vi.fn(async () => undefined),
  chargePost: vi.fn(async () => undefined),
  releasePost: vi.fn(async () => undefined),
  releaseUser: vi.fn(async () => undefined),
  liveUntilFor: vi.fn(async () => null),
  earlier: (a: Date | null, b: Date | null) => a ?? b,
  shopToPostAs: vi.fn(async () => ({ id: 'b1', name: 'A shop' })),
  bidSubject: (projectId: string, userId: string) => `bid:${projectId}:${userId}`,
  applicationSubject: (jobId: string, userId: string) => `application:${jobId}:${userId}`,
  postingPlan: vi.fn(async () => null),
}));
vi.mock('./work-taxonomy.service.js', () => ({
  assertWorkCategoryUsable: vi.fn(async () => undefined),
  workCategoryScope: vi.fn(async (id: string) => [id]),
}));
vi.mock('./job-taxonomy.service.js', () => ({
  assertJobCategoryUsable: vi.fn(async () => undefined),
  jobCategoryScope: vi.fn(async (id: string) => [id]),
}));
vi.mock('./book-taxonomy.service.js', () => ({
  assertBookCategoryUsable: vi.fn(async () => undefined),
  bookCategoryScope: vi.fn(async (id: string) => [id]),
}));
vi.mock('./business-category.service.js', () => ({
  assertBusinessCategoryUsable: vi.fn(async () => undefined),
  businessCategoryScope: vi.fn(async (id: string) => [id]),
}));
vi.mock('./project-cards.service.js', () => ({
  PROJECT_CARD_SELECT: {},
  clientStats: vi.fn(async () => new Map()),
  freelancerStats: vi.fn(async () => new Map()),
  presentProjectCards: vi.fn(async (rows: unknown[]) => rows),
  projectActivity: vi.fn(async () => []),
}));
vi.mock('./job-cards.service.js', () => ({
  JOB_CARD_SELECT: {},
  presentJobCards: vi.fn(async (rows: unknown[]) => rows),
}));
vi.mock('./job-seeker.service.js', () => ({
  notifyMatchingAlerts: vi.fn(async () => undefined),
  skillMatch: vi.fn(() => ({ matched: [], missing: [] })),
}));
vi.mock('./accounts.service.js', () => ({
  announceStaffAccount: vi.fn(),
  createMemberAccount: vi.fn(async () => ({ id: 'member-1' })),
}));

import { createShop } from './trademaster-shop.service.js';
import { createService, placeOrder, submitService } from './service-catalog.service.js';
import { createBook } from './books.service.js';
import { createOffer, createRequest } from './book-market.service.js';
import { saveOwnExpert } from './experts.service.js';
import { createProject, placeBid, submitProject } from './freelance.service.js';
import { apply, createJob, submitJob } from './jobs.service.js';
import { signNda } from './project-work.service.js';
import { PUBLIC_COMPANY_WHERE, saveOwnCompany } from './company.service.js';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.freshPrisma();
  // The gate, as the real one behaves: it throws, and it says so loudly.
  mocks.assertVerified.mockImplementation(async () => {
    throw new AppError('احراز هویت لازم است.', 403);
  });
});

describe('still required: these are the selling acts', () => {
  it('opens a shop', async () => {
    await expect(createShop('u1', {} as Parameters<typeof createShop>[1], {} as Parameters<typeof createShop>[2])).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('lists a service', async () => {
    await expect(createService('u1', {} as Parameters<typeof createService>[1], [])).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('submits a service for review', async () => {
    mocks.prisma.service.findUnique.mockResolvedValue({
      id: 'sv1',
      ownerId: 'u1',
      moderationStatus: 'DRAFT',
      state: 'ACTIVE',
      title: 'Logo design',
    });

    await expect(submitService('u1', 'sv1')).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('lists a book for sale', async () => {
    await expect(createBook('u1', {} as Parameters<typeof createBook>[1], null)).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('posts a book offer', async () => {
    await expect(createOffer('u1', {} as Parameters<typeof createOffer>[1], [])).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('bids on a project', async () => {
    await expect(placeBid('u1', 'p1', {} as Parameters<typeof placeBid>[2], null)).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });

  it('saves a consultant profile', async () => {
    await expect(saveOwnExpert('u1', {} as Parameters<typeof saveOwnExpert>[1], null)).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.assertVerified).toHaveBeenCalledWith('u1');
  });
});

describe('no longer required: buying, applying, posting and signing', () => {
  it('posts a job vacancy', async () => {
    // Hiring is not selling. The post may still fail on the empty input here;
    // what matters is that the identity gate is never asked.
    await createJob('u1', {} as Parameters<typeof createJob>[1]).catch(() => undefined);
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('submits a job for review', async () => {
    mocks.prisma.jobPost.findUnique.mockResolvedValue({ id: 'j1', authorId: 'u1', moderationStatus: 'DRAFT' });

    await submitJob('u1', 'j1').catch(() => undefined);
    expect(mocks.assertVerified).not.toHaveBeenCalled();
  });

  it('orders a service', async () => {
    // The request reaches the listing lookup — a plain 404 for a service that
    // is not there — rather than the identity gate that used to run first.
    await expect(placeOrder('u1', 'sv1', {} as Parameters<typeof placeOrder>[2])).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('asks to buy a book', async () => {
    await expect(createRequest('u1', 'bk1', {} as Parameters<typeof createRequest>[2])).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('applies for a job', async () => {
    await expect(apply('u1', 'j1', {}, null)).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('creates a project', async () => {
    const project = await createProject('u1', {} as Parameters<typeof createProject>[1], []);

    expect(project).toBeTruthy();
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    // The staff pause-breaker still runs: it is not an identity check.
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('submits a project for review', async () => {
    mocks.prisma.freelanceProject.findUnique.mockResolvedValue({
      id: 'p1',
      authorId: 'u1',
      title: 'A project',
      code: 'FR0001',
      state: 'OPEN',
      moderationStatus: 'DRAFT',
      visibility: 'PUBLIC',
    });

    await expect(submitProject('u1', 'p1')).resolves.toBeTruthy();
    expect(mocks.assertVerified).not.toHaveBeenCalled();
  });

  it('signs a project NDA', async () => {
    mocks.prisma.freelanceProject.findFirst.mockResolvedValue({
      id: 'p1',
      nda: 'Mutual non-disclosure.',
      authorId: 'somebody-else',
    });

    mocks.prisma.projectNdaSignature.upsert.mockResolvedValue({
      signedAt: new Date(),
      signedName: 'Ali Ahmadi',
    });

    await expect(signNda('u1', 'p1', 'Ali Ahmadi')).resolves.toMatchObject({ signedName: 'Ali Ahmadi' });
    expect(mocks.assertVerified).not.toHaveBeenCalled();
  });

  it('creates a company page', async () => {
    mocks.prisma.company.findUnique.mockResolvedValue({
      id: 'c1',
      logoStoredName: null,
      coverStoredName: null,
    });
    mocks.prisma.company.update.mockResolvedValue({ id: 'c1', slug: 'acme' });

    await expect(
      saveOwnCompany('u1', {} as Parameters<typeof saveOwnCompany>[1], {} as Parameters<typeof saveOwnCompany>[2])
    ).resolves.toMatchObject({ id: 'c1' });
    expect(mocks.assertVerified).not.toHaveBeenCalled();
    expect(mocks.assertMarketplaceAllowed).toHaveBeenCalledWith('u1');
  });

  it('shows a company page whatever the owner’s verification says', () => {
    // The directory used to hide pages whose owner was not verified; only
    // deletion, a staff pause and a staff hide may still do that.
    expect(PUBLIC_COMPANY_WHERE).toMatchObject({
      hidden: false,
      owner: { deletedAt: null, marketplacePaused: false },
    });
    expect(JSON.stringify(PUBLIC_COMPANY_WHERE)).not.toContain('verification');
  });
});
