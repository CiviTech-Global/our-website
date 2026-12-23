import type { Prisma } from '@prisma/client';
import { PUBLIC_LISTING_WHERE } from './moderation.js';

/**
 * What the public may see of the book market, said once.
 *
 * The board, the book page and the shelf counts each used to carry their own
 * idea of it, and they disagreed: a verified book had a page nobody could find
 * a link to, and a shelf could count a book the board would not show.
 */

/** An offer a visitor can see and buy. The sitemap lists books with at least one. */
export const PUBLIC_OFFER_WHERE = {
  ...PUBLIC_LISTING_WHERE,
  bookId: { not: null },
  quantity: { gt: 0 },
  seller: { deletedAt: null, marketplacePaused: false },
} as const satisfies Prisma.BookListingWhereInput;

/**
 * A book a visitor can see: one with a copy for sale, or one staff have
 * verified, which is listed as "no copies right now". An unverified book with
 * nothing for sale is a stranger's typing that nobody has checked.
 */
export const PUBLIC_BOOK_WHERE: Prisma.BookWhereInput = {
  OR: [{ listings: { some: PUBLIC_OFFER_WHERE } }, { verified: true }],
};
