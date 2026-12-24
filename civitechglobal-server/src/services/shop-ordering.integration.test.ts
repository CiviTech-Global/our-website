import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Each shop is a showcase or takes orders, against the real database: the
 * switch, what checkout does with it, and an order's stock and money under
 * the races the paths are written for.
 */

// The switch is one row for the whole site, and the crypto tests, which run
// beside these, turn it on.
vi.mock('./crypto/wallets.service.js', async (original) => ({
  ...(await original<typeof import('./crypto/wallets.service.js')>()),
  cryptoIsOn: async () => false,
}));

const { prisma } = await import('../config/database.js');
const { getPublicShop, setShopOrdering } = await import('./trademaster-shop.service.js');
const { getPublicProduct } = await import('./trademaster-product.service.js');
const { checkout, confirmPayment, moveOrder, startPayment } = await import('./trademaster-order.service.js');
const { orderShares } = await import('./payment/settlement.service.js');
const { emailLookupHash } = await import('./auth.service.js');

const RUN = randomUUID().slice(0, 8);
const DELIVERY = { recipientName: 'B', recipientPhone: '09120000000', province: 'P', city: 'C', address: 'A' };
let ownerId = '';
let buyerId = '';
let shopId = '';
let productId = '';

async function user(tag: string) {
  const email = `ordering-${RUN}-${tag}@test.invalid`;
  const row = await prisma.user.create({
    data: { email, emailHash: emailLookupHash(email), password: 'x', firstName: 'O', lastName: 'T', username: `ordering${RUN}${tag}` },
    select: { id: true },
  });
  return row.id;
}

const stock = async () => (await prisma.product.findUniqueOrThrow({ where: { id: productId } })).stock;
const order = async () => (await checkout(buyerId, [{ productId, quantity: 1 }], DELIVERY))[0]!;

beforeAll(async () => {
  ownerId = await user('owner');
  buyerId = await user('buyer');
  const live = { moderationStatus: 'APPROVED', state: 'OPEN', publishedAt: new Date() } as const;
  shopId = (
    await prisma.business.create({
      data: { code: `S${RUN}`, slug: `shop-${RUN}`, ownerId, name: `Shop ${RUN}`, summary: 'A shop for a test.', ...live },
      select: { id: true },
    })
  ).id;
  productId = (
    await prisma.product.create({
      data: { code: `P${RUN}`, slug: `mug-${RUN}`, businessId: shopId, title: 'Mug', summary: 'A mug for a test.', price: 100_000n, stock: 10, ...live },
      select: { id: true },
    })
  ).id;
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  const intents = await prisma.paymentIntent.findMany({ where: { order: { businessId: shopId } }, select: { id: true, reference: true } });
  const posted = { referenceType: 'payment_intent', referenceId: { in: intents.map((intent) => intent.id) } };
  await prisma.ledgerEntry.deleteMany({ where: { transaction: posted } });
  await prisma.ledgerTransaction.deleteMany({ where: posted });
  await prisma.revenueEntry.deleteMany({ where: { source: { in: intents.map((intent) => `payment:${intent.reference}`) } } });
  await prisma.paymentIntent.deleteMany({ where: { id: { in: intents.map((intent) => intent.id) } } });
  await prisma.order.deleteMany({ where: { businessId: shopId } });
  await prisma.product.deleteMany({ where: { businessId: shopId } });
  await prisma.business.deleteMany({ where: { id: shopId } });
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, buyerId] } } });
  await prisma.$disconnect();
});

describe('a shop’s own ordering switch', () => {
  it('starts as a showcase, which checkout refuses without touching the stock', async () => {
    expect(await getPublicShop(`shop-${RUN}`)).toMatchObject({ acceptsOrders: false });
    await expect(order()).rejects.toMatchObject({ statusCode: 409, message: expect.stringContaining(`Shop ${RUN}`) });
    expect(await stock()).toBe(10);
  });

  it('is the owner’s to turn, not a stranger’s', async () => {
    await expect(setShopOrdering(shopId, true, buyerId)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('cannot open a shop on a site with no payment gateway', async () => {
    vi.stubEnv('PAYMENT_DRIVER', 'zibal');
    vi.stubEnv('ZIBAL_MERCHANT_ID', '');
    await expect(setShopOrdering(shopId, true, ownerId)).rejects.toMatchObject({ statusCode: 503 });
  });

  it('opens a published shop for orders, leaves it published, and closes again', async () => {
    await setShopOrdering(shopId, true, ownerId);
    expect(await getPublicProduct(`shop-${RUN}`, `mug-${RUN}`)).toMatchObject({ shop: { acceptsOrders: true } });
    const placed = await order();
    expect(await stock()).toBe(9);

    // Back to a showcase: nothing new, but the order placed is still finished.
    await setShopOrdering(shopId, false);
    await expect(order()).rejects.toMatchObject({ statusCode: 409 });
    await expect(startPayment(buyerId, placed.id, 'http://localhost/return')).resolves.toBeTruthy();
    await moveOrder(buyerId, placed.id, 'CANCELLED');
    expect(await stock()).toBe(10);
    await setShopOrdering(shopId, true);
  });
});

describe('an order under pressure', () => {
  it('returns the stock once, however many times cancel is pressed', async () => {
    const { id } = await order();
    const results = await Promise.allSettled([1, 2, 3].map(() => moveOrder(buyerId, id, 'CANCELLED')));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await stock()).toBe(10);
  });

  it('heals an order whose first confirmation stopped half way', async () => {
    const { id } = await order();
    const { reference } = await startPayment(buyerId, id, 'http://localhost/return');
    await prisma.paymentIntent.updateMany({ where: { reference }, data: { status: 'SUCCEEDED', settledAt: new Date() } });
    await confirmPayment(reference, buyerId);
    expect(await prisma.order.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'PAID', internalNote: null });
  });

  it('books the sale as owed to the seller, not as our income', async () => {
    vi.stubEnv('PAYMENT_PARTNER_COMMISSION_PERCENT', '10');
    const { id } = await order();
    const { reference } = await startPayment(buyerId, id, 'http://localhost/return');
    await confirmPayment(reference, buyerId);
    const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { reference } });
    const entries = await prisma.ledgerEntry.findMany({
      where: { transaction: { referenceType: 'payment_intent', referenceId: intent.id } },
      select: { direction: true, amount: true, account: { select: { code: true } } },
    });
    expect(Object.fromEntries(entries.map((entry) => [entry.account.code, `${entry.direction} ${entry.amount}`]))).toEqual({
      'asset:gateway-clearing': 'DEBIT 100000',
      'revenue:marketplace-commission': 'CREDIT 10000',
      'liability:partner-payable': 'CREDIT 90000',
    });
    expect(await prisma.revenueEntry.findMany({ where: { source: `payment:${reference}` } })).toMatchObject([{ amount: 10_000n }]);
  });

  it('counts only the remainder when the gateway already paid the seller', () => {
    expect(orderShares(100_000n, [{ iban: 'IR', amount: '90000' }], 10)).toEqual({ received: 10_000n, commission: 10_000n, payable: 0n });
    expect(orderShares(100_000n, null, 0)).toEqual({ received: 100_000n, commission: 0n, payable: 100_000n });
  });
});
