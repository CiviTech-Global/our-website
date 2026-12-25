import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Which books a visitor finds, against the real database.
 *
 * Staff verified books and then could not find them on the site: only a book
 * with an approved copy for sale was ever listed.
 */

const { prisma } = await import('../config/database.js');
const { getBook, listBoard, listCatalogForStaff } = await import('./book-market.service.js');
const { listBookCategories } = await import('./book-taxonomy.service.js');
const { emailLookupHash } = await import('./auth.service.js');

const RUN = randomUUID().slice(0, 8);
let sellerId = '';
let categoryId = '';

async function book(tag: string, verified: boolean, offer?: { moderationStatus: 'APPROVED' | 'PENDING_REVIEW' | 'DRAFT' }) {
  const title = `Shelf ${RUN} ${tag}`;
  const row = await prisma.book.create({
    data: { code: `T${RUN}${tag}`.toUpperCase(), title, authors: ['A'], searchText: title.toLowerCase(), verified, categoryId },
    select: { id: true, code: true },
  });
  if (offer) {
    await prisma.bookListing.create({
      data: {
        code: `L${RUN}${tag}`.toUpperCase(),
        sellerId,
        bookId: row.id,
        title,
        bookAuthor: 'A',
        description: 'A copy, for a test.',
        condition: 'USED',
        grade: 'GOOD',
        price: 100_000n,
        deliveryOptions: ['POST'],
        publishedAt: new Date(),
        ...offer,
      },
    });
  }
  return row;
}

const board = (extra = {}) => listBoard({ page: 1, pageSize: 20, search: `Shelf ${RUN}`, ...extra });
const tags = (page: { items: Array<{ title: string }> }) => page.items.map((item) => item.title.split(' ').pop());

beforeAll(async () => {
  const email = `shelf-${RUN}@test.invalid`;
  sellerId = (
    await prisma.user.create({
      data: { email, emailHash: emailLookupHash(email), password: 'x', firstName: 'S', lastName: 'T', username: `shelf${RUN}` },
      select: { id: true },
    })
  ).id;
  categoryId = (await prisma.bookCategory.create({ data: { slug: `shelf-${RUN}`, name: RUN, nameEn: RUN }, select: { id: true } })).id;
  await book('verified', true);
  await book('unchecked', false);
  await book('waiting', false, { moderationStatus: 'PENDING_REVIEW' });
  await book('selling', false, { moderationStatus: 'APPROVED' });
});

afterAll(async () => {
  await prisma.bookListing.deleteMany({ where: { sellerId } });
  await prisma.book.deleteMany({ where: { categoryId } });
  await prisma.bookCategory.deleteMany({ where: { id: categoryId } });
  await prisma.user.deleteMany({ where: { id: sellerId } });
  await prisma.$disconnect();
});

describe('the public shelf', () => {
  it.each([undefined, 'newest', 'priceAsc', 'priceDesc', 'popular'] as const)(
    'lists what can be bought, then verified books without a copy (%s)',
    async (sort) => {
      const page = await board({ sort });
      expect(tags(page)).toEqual(['selling', 'verified']);
      expect(page.items[0]).toMatchObject({ lowestPrice: '100000', offerCount: 1 });
      expect(page.items[1]).toMatchObject({ lowestPrice: null, offerCount: 0, bestGrade: null, discountPercent: 0 });
    },
  );

  it('leaves them out when the visitor asks for something only a copy has', async () => {
    for (const filter of [{ grade: 'ACCEPTABLE' as const }, { priceMax: 200_000n }, { delivery: 'POST' }]) {
      expect(tags(await board(filter))).toEqual(['selling']);
    }
    expect(tags(await board({ discounted: true }))).toEqual([]);
  });

  it('counts the shelf as the board lists it', async () => {
    const shelf = (await listBookCategories()).find((row) => row.id === categoryId);
    expect(shelf?.bookCount).toBe((await board({ categoryId })).total);
  });

  it('opens the page of every book it lists, and of no other', async () => {
    await expect(getBook(`T${RUN}verified`)).resolves.toMatchObject({ lowestPrice: null, offers: [] });
    await expect(getBook(`T${RUN}waiting`)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('the staff catalogue', () => {
  it('says where each book’s copies stand', async () => {
    const page = await listCatalogForStaff({ page: 1, pageSize: 20, search: `Shelf ${RUN}` });
    const of = (tag: string) => page.items.find((row) => row.title.endsWith(tag))?.offers;
    expect(of('selling')).toEqual({ live: 1, pending: 0, draft: 0 });
    expect(of('waiting')).toEqual({ live: 0, pending: 1, draft: 0 });
    expect(of('verified')).toEqual({ live: 0, pending: 0, draft: 0 });
  });
});
