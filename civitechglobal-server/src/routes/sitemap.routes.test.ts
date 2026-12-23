import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

/**
 * The dynamic sitemap against a database we control: every listing that
 * should appear appears, everything that should not (unpublished, inactive,
 * closed) stays out, and the XML carries its own content type.
 */

const findMany = vi.fn();
const shopFindMany = vi.fn(async () => [] as unknown[]);
const listingFindMany = vi.fn(async () => [] as unknown[]);
// The job board's landing pages, each on a mock of its own for the same reason.
const jobGroupBy = vi.fn(async () => [] as unknown[]);
const companyFindMany = vi.fn(async () => [] as unknown[]);
const categoryFindMany = vi.fn(async () => [] as unknown[]);
const programFindMany = vi.fn(async () => [] as unknown[]);

vi.mock('../config/database.js', () => ({
  prisma: {
    insuranceProduct: { findMany: (...args: unknown[]) => findMany(...args) },
    jobPost: {
      findMany: (...args: unknown[]) => findMany(...args),
      groupBy: (...args: unknown[]) => jobGroupBy(...args),
    },
    company: { findMany: (...args: unknown[]) => companyFindMany(...args) },
    jobCategory: { findMany: (...args: unknown[]) => categoryFindMany(...args) },
    freelanceProject: { findMany: (...args: unknown[]) => findMany(...args) },
    bookListing: { findMany: (...args: unknown[]) => findMany(...args) },
    // The second-generation catalogue, which /books/<code> reads while it is on.
    book: { findMany: (...args: unknown[]) => findMany(...args) },
    // The catalogue's own two queries, on mocks of their own so the order the
    // four listing queries above are answered in is unchanged.
    business: { findMany: (...args: unknown[]) => shopFindMany(...args) },
    product: { findMany: (...args: unknown[]) => listingFindMany(...args) },
    program: { findMany: (...args: unknown[]) => programFindMany(...args) },
  },
}));

// The route table is what wires the mocked prisma in; import after the mock.
const { createApp } = await import('../app.js');

const app = createApp();

describe('GET /api/sitemap/extras.xml', () => {
  it('lists active products and open published listings only', async () => {
    findMany
      .mockResolvedValueOnce([{ slug: 'third-party-auto', updatedAt: new Date('2026-08-06') }])
      .mockResolvedValueOnce([{ code: 'JOB-1', updatedAt: new Date('2026-08-01') }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ code: 'BOOK-9', updatedAt: new Date('2026-07-20') }]);

    const response = await request(app).get('/api/sitemap/extras.xml');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/xml');
    expect(response.text).toContain('<loc>https://rayantamaddonjahangostar.ir/insurance/third-party-auto</loc>');
    expect(response.text).toContain('<loc>https://rayantamaddonjahangostar.ir/jobs/JOB-1</loc>');
    expect(response.text).toContain('<loc>https://rayantamaddonjahangostar.ir/books/BOOK-9</loc>');
    // fa-IR self-reference and x-default on every URL.
    expect(response.text).toContain('hreflang="fa-IR"');
    expect(response.text).toContain('hreflang="x-default"');
    // A product is written in Persian and English: both addresses are listed,
    // each naming the other, as the page itself does.
    expect(response.text).toContain('<loc>https://rayantamaddonjahangostar.ir/en/insurance/third-party-auto</loc>');
    expect(response.text).toContain(
      'hreflang="en" href="https://rayantamaddonjahangostar.ir/en/insurance/third-party-auto"',
    );
    // Listings are Persian content: no English address for them.
    expect(response.text).not.toContain('/en/jobs/JOB-1');
    // CLOSED listings never reach the route: the query itself filters them;
    // here we assert nothing the query excluded leaks in via shaping.
    expect(response.text).not.toContain('undefined');
  });

  it('serves an empty-but-valid urlset when nothing is open', async () => {
    findMany.mockResolvedValue([]);

    const response = await request(app).get('/api/sitemap/extras.xml');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<urlset');
    // Only the pages that exist whether or not anything is listed — the
    // marketplace's own and the company directory — and only while those
    // modules are on, as they are outside production.
    const locs = response.text.match(/<loc>[^<]+<\/loc>/g) ?? [];
    expect(
      locs.every((loc) => /\/(marketplace(\/shops|\/products|\/join)?|companies)<\/loc>$/.test(loc)),
    ).toBe(true);
  });
});

describe('the marketplace', () => {
  it('lists public shops and listings, with Persian slugs encoded', async () => {
    findMany.mockResolvedValue([]);
    shopFindMany.mockResolvedValueOnce([{ slug: 'آرایشگاه-نگین', updatedAt: new Date('2026-09-30') }]);
    listingFindMany.mockResolvedValueOnce([
      { slug: 'اصلاح-مو', updatedAt: new Date('2026-09-30'), business: { slug: 'آرایشگاه-نگین' } },
    ]);

    const response = await request(app).get('/api/sitemap/extras.xml');

    const shop = encodeURIComponent('آرایشگاه-نگین');
    expect(response.text).toContain(`/marketplace/shops/${shop}</loc>`);
    expect(response.text).toContain(
      `/marketplace/products/${shop}/${encodeURIComponent('اصلاح-مو')}</loc>`
    );
    expect(response.text).toContain('/marketplace/join</loc>');
    // Asked with the public predicates, and nothing else.
    expect(shopFindMany.mock.calls[0][0]).toMatchObject({ where: { moderationStatus: 'APPROVED', state: 'OPEN' } });
  });
});

describe('the job board', () => {
  it('lists provinces and categories with open roles, and public companies', async () => {
    findMany.mockResolvedValue([]);
    jobGroupBy
      // By province: one known, one stored before the fixed list existed.
      .mockResolvedValueOnce([
        { province: 'قزوین', _max: { updatedAt: new Date('2026-10-01') } },
        { province: 'Somewhere', _max: { updatedAt: new Date('2026-10-01') } },
      ])
      // By category.
      .mockResolvedValueOnce([{ jobCategoryId: 'c1', _max: { updatedAt: new Date('2026-10-01') } }])
      // By country.
      .mockResolvedValueOnce([
        { country: 'IR', _max: { updatedAt: new Date('2026-10-01') } },
        { country: 'DE', _max: { updatedAt: new Date('2026-10-01') } },
      ]);
    categoryFindMany.mockResolvedValueOnce([
      { slug: 'web-development', parent: { slug: 'it-software', active: true } },
    ]);
    companyFindMany.mockResolvedValueOnce([{ slug: 'رایان-تمدن', updatedAt: new Date('2026-10-02') }]);

    const response = await request(app).get('/api/sitemap/extras.xml');

    expect(response.text).toContain('/jobs/in/qazvin</loc>');
    expect(response.text).toContain('/jobs/country/de</loc>');
    expect(response.text).not.toContain('Somewhere');
    // The child's page, and its parent's, since the parent's page lists it too.
    expect(response.text).toContain('/jobs/category/web-development</loc>');
    expect(response.text).toContain('/jobs/category/it-software</loc>');
    expect(response.text).toContain(`/companies/${encodeURIComponent('رایان-تمدن')}</loc>`);
  });
});

describe('what counts as visible', () => {
  it('asks the database for the same rows the public pages show', async () => {
    // The mock is shared with the cases above; only this run's calls count.
    findMany.mockClear();
    findMany.mockResolvedValue([]);

    await request(app).get('/api/sitemap/extras.xml').expect(200);

    // Three listing queries, each filtered the way the public detail routes
    // filter. "OPEN with a published date" is not enough on its own: a listing
    // pulled after publication keeps both and would be advertised here while
    // its own page answers 404.
    const listingQueries = findMany.mock.calls
      .map(([args]) => (args as { where: Record<string, unknown> }).where)
      .filter((where) => 'state' in where);

    // Jobs and projects; books are the catalogue's, checked below.
    expect(listingQueries).toHaveLength(2);
    for (const where of listingQueries) {
      expect(where).toMatchObject({
        moderationStatus: 'APPROVED',
        state: 'OPEN',
        publishedAt: { not: null },
      });
    }
    // An invite-only project's page answers 404, so it is no sitemap entry.
    expect(listingQueries[1]).toMatchObject({ visibility: 'PUBLIC' });
    // Books: catalogue entries somebody is actually offering.
    const bookQuery = findMany.mock.calls
      .map(([args]) => (args as { where: Record<string, unknown> }).where)
      .find((where) => 'listings' in where);
    expect(bookQuery).toMatchObject({ listings: { some: { moderationStatus: 'APPROVED', state: 'OPEN' } } });
  });
});
