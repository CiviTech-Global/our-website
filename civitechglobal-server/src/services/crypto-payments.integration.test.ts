import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Incoming } from './crypto/chains.js';
import type { Coin } from './crypto/coins.js';

/**
 * Paying in crypto, against the real database, with the chain and the prices
 * standing in: what arrives at an address is what each test says arrived.
 */

const arrived: Array<Incoming & { address: string }> = [];
const TETHER = 100_000n;
const RATES: Record<Coin, bigint> = {
  USDT: TETHER,
  USDT_BSC: TETHER,
  USDT_TON: TETHER,
  USDT_SOL: TETHER,
  USDT_ETH: TETHER,
  TRX: 30_000n,
  TON: 70_000n,
  BTC: 5_000_000_000n,
  BNB: 50_000_000n,
  SOL: 18_000_000n,
  DOGE: 14_000n,
};
vi.mock('./crypto/chains.js', () => ({
  incoming: async (_coin: string, address: string) => arrived.filter((tx) => tx.address === address),
}));
vi.mock('./crypto/rates.js', () => ({ tomanRates: async () => RATES, rateOf: async (coin: Coin) => RATES[coin] }));

const { prisma } = await import('../config/database.js');
const { hashPassword } = await import('../utils/password.js');
const { emailLookupHash } = await import('./auth.service.js');
const checkout = await import('./crypto/checkout.service.js');
const wallets = await import('./crypto/wallets.service.js');
const links = await import('./payment/payment-request.service.js');
const { confirmByReference } = await import('./payment/confirmation.service.js');
const orders = await import('./trademaster-order.service.js');
const { setShopOrdering } = await import('./trademaster-shop.service.js');
const subscriptions = await import('./billing/subscription.service.js');
const programs = await import('./programs.service.js');
const { sweepCryptoTransfers } = await import('../worker/jobs/crypto-transfers.js');

const RUN = randomUUID().slice(0, 8);
const OURS = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
const THEIRS = 'TMuA6YqfCeX8EhbfYEg5y7S4DqzSJireY9';
const PASSWORD = `pw-${RUN}`;
const users: Record<string, string> = {};
const billIds: string[] = [];
let before: Awaited<ReturnType<typeof prisma.siteSetting.findUnique>>;

async function user(tag: string, role: 'USER' | 'SUPER_ADMIN' = 'USER') {
  const email = `crypto-${RUN}-${tag}@test.invalid`;
  const { id } = await prisma.user.create({
    data: { email, emailHash: emailLookupHash(email), password: await hashPassword(PASSWORD), firstName: tag, lastName: RUN, username: `crypto${RUN}${tag}`, role },
    select: { id: true },
  });
  users[tag] = id;
}

async function start(extra: Partial<Parameters<typeof links.createPaymentRequest>[1]> = {}) {
  const bill = await links.createPaymentRequest(users.staff!, { title: `Crypto ${RUN}`, amount: 1_000_000n, currency: 'IRT', ...extra });
  billIds.push(bill.id);
  const { reference, redirectUrl } = await links.startPayment(bill.code, 'en', 'crypto');
  return { bill, reference, redirectUrl };
}

const legs = (reference: string) =>
  prisma.cryptoTransfer.findMany({ where: { intent: { reference } }, orderBy: [{ createdAt: 'asc' }, { recipient: 'asc' }] });
const units = (n: string | bigint) => BigInt(n);
const send = (address: string, amount: bigint, at = new Date(), txId = randomUUID().replace(/-/g, '').padEnd(64, '0')) => {
  arrived.push({ address, units: amount, at, txId });
  return txId;
};
const paidAt = async (id: string) => (await prisma.paymentRequest.findUniqueOrThrow({ where: { id } })).paidAt;

beforeAll(async () => {
  before = await prisma.siteSetting.findUnique({ where: { key: 'crypto_payments' } });
  await user('staff', 'SUPER_ADMIN');
  await user('partner');
  await user('plain');
  // A change keeps the networks it does not name, so this starts from none.
  await prisma.siteSetting.deleteMany({ where: { key: 'crypto_payments' } });
  await wallets.saveCryptoSettings(users.staff!, { enabled: true, wallets: { TRON: OURS } }, PASSWORD);
  await wallets.saveOwnPayee(users.partner!, 'user', users.partner!, { iban: null, wallets: { TRON: THEIRS }, password: PASSWORD });
}, 30_000);

beforeEach(() => {
  arrived.length = 0;
});

afterAll(async () => {
  const userIds = Object.values(users);
  const intents = await prisma.paymentIntent.findMany({
    where: {
      OR: [
        { paymentRequestId: { in: billIds } },
        { paymentRequest: { payerUserId: { in: userIds } } },
        { order: { buyerId: { in: userIds } } },
        { subscription: { userId: { in: userIds } } },
      ],
    },
    select: { id: true, reference: true },
  });
  const posted = { referenceType: 'payment_intent', referenceId: { in: intents.map((row) => row.id) } };
  await prisma.ledgerEntry.deleteMany({ where: { transaction: posted } });
  await prisma.ledgerTransaction.deleteMany({ where: posted });
  await prisma.revenueEntry.deleteMany({ where: { source: { in: intents.map((row) => `payment:${row.reference}`) } } });
  await prisma.programEnrollment.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.program.deleteMany({ where: { createdById: { in: userIds } } });
  await prisma.paymentIntent.deleteMany({ where: { id: { in: intents.map((row) => row.id) } } });
  await prisma.paymentRequest.deleteMany({ where: { OR: [{ id: { in: billIds } }, { payerUserId: { in: userIds } }] } });
  await prisma.order.deleteMany({ where: { buyerId: { in: userIds } } });
  await prisma.planSubscription.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.product.deleteMany({ where: { business: { ownerId: { in: userIds } } } });
  await prisma.business.deleteMany({ where: { ownerId: { in: userIds } } });
  const ids = userIds;
  await prisma.marketplaceAuditEntry.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.siteSetting.deleteMany({ where: { key: 'crypto_payments' } });
  if (before) await prisma.siteSetting.create({ data: { key: before.key, value: before.value as object, updatedById: before.updatedById } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('a payment that is all ours', () => {
  it('asks for one exact amount and is paid when it arrives', async () => {
    const { bill, reference, redirectUrl } = await start();
    expect(redirectUrl).toContain(`/en/pay/crypto?ref=${reference}`);
    await checkout.quote(reference, 'USDT');
    const [leg, ...more] = await legs(reference);
    expect(more).toHaveLength(0);
    expect(leg).toMatchObject({ recipient: 'PLATFORM', address: OURS, status: 'WAITING' });
    // 10 USDT and a tail below a cent.
    expect(units(leg!.amountUnits)).toBeGreaterThan(10_000_000n);
    expect(units(leg!.amountUnits)).toBeLessThan(10_010_000n);

    expect((await confirmByReference(reference)).status).toBe('PENDING');
    expect(await paidAt(bill.id)).toBeNull();

    send(OURS, units(leg!.amountUnits));
    expect(await sweepCryptoTransfers()).toEqual({ confirmed: 1 });
    expect(await paidAt(bill.id)).not.toBeNull();
    expect((await checkout.viewCheckout(reference)).state).toBe('PAID');
    // Asked again, nothing happens twice.
    expect(await sweepCryptoTransfers()).toEqual({ confirmed: 0 });
    const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { reference } });
    const entries = await prisma.ledgerEntry.findMany({ where: { transaction: { referenceId: intent.id } }, include: { account: true } });
    expect(entries.find((row) => row.direction === 'DEBIT')).toMatchObject({ amount: 1_000_000n, account: { code: 'asset:crypto-wallets' } });
  });

  it('keeps the amount when the page is loaded again', async () => {
    const { reference } = await start();
    await checkout.quote(reference, 'USDT');
    await checkout.quote(reference, 'USDT');
    expect(await legs(reference)).toHaveLength(1);
  });

  it('still recognises the first coin after the payer looked at another', async () => {
    const { bill, reference } = await start();
    await checkout.quote(reference, 'USDT');
    await checkout.quote(reference, 'TRX');
    const [first, second] = await legs(reference);
    expect([first!.status, second!.status]).toEqual(['REPLACED', 'WAITING']);
    send(OURS, units(first!.amountUnits));
    await sweepCryptoTransfers();
    expect(await paidAt(bill.id)).not.toBeNull();
    expect((await legs(reference)).map((leg) => leg.status)).toEqual(['CONFIRMED', 'REPLACED']);
  });

  it('gives two payers of the same price different amounts', async () => {
    const [a, b] = [await start(), await start()];
    await checkout.quote(a.reference, 'USDT');
    await checkout.quote(b.reference, 'USDT');
    const [[legA], [legB]] = [await legs(a.reference), await legs(b.reference)];
    expect(legA!.amountUnits).not.toBe(legB!.amountUnits);
    send(OURS, units(legB!.amountUnits));
    await sweepCryptoTransfers();
    expect(await paidAt(a.bill.id)).toBeNull();
    expect(await paidAt(b.bill.id)).not.toBeNull();
  });

  it('offers only the coins we have a wallet for', async () => {
    const { reference } = await start();
    expect((await checkout.viewCheckout(reference)).coins.map((row) => row.coin)).toEqual(['USDT', 'TRX']);
    await expect(checkout.quote(reference, 'BTC')).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('what does not match', () => {
  it('sends a late transfer to a person, who can accept it', async () => {
    const { bill, reference } = await start();
    await checkout.quote(reference, 'TRX');
    const [leg] = await legs(reference);
    send(OURS, units(leg!.amountUnits), new Date(Date.now() + 2 * 3_600_000));
    await sweepCryptoTransfers();
    expect(await paidAt(bill.id)).toBeNull();
    expect((await legs(reference))[0]!.status).toBe('REVIEW');

    const accepted = await checkout.reviewTransfer(users.staff!, leg!.id, true);
    expect(accepted).toBe(reference);
    await confirmByReference(accepted!);
    expect(await paidAt(bill.id)).not.toBeNull();
    await expect(checkout.reviewTransfer(users.staff!, leg!.id, true)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('never pays a bill with a wrong amount by itself', async () => {
    const { bill, reference } = await start();
    await checkout.quote(reference, 'USDT');
    const [leg] = await legs(reference);
    const txId = send(OURS, 9_000_000n);
    await sweepCryptoTransfers();
    expect((await legs(reference))[0]!.status).toBe('WAITING');

    await checkout.claim(reference, leg!.id, txId);
    await sweepCryptoTransfers();
    expect((await legs(reference))[0]).toMatchObject({ status: 'REVIEW', receivedUnits: '9000000' });
    await checkout.reviewTransfer(users.staff!, leg!.id, false);
    expect(await paidAt(bill.id)).toBeNull();
  });

  it("does not let somebody claim a stranger's payment", async () => {
    const [victim, thief] = [await start(), await start()];
    await checkout.quote(victim.reference, 'USDT');
    await checkout.quote(thief.reference, 'USDT');
    const [mine] = await legs(victim.reference);
    const [other] = await legs(thief.reference);
    const txId = send(OURS, units(mine!.amountUnits));
    await checkout.claim(thief.reference, other!.id, txId);
    await sweepCryptoTransfers();
    expect(await paidAt(victim.bill.id)).not.toBeNull();
    expect(await paidAt(thief.bill.id)).toBeNull();
    expect((await legs(thief.reference))[0]!.status).toBe('WAITING');
    await expect(checkout.claim(thief.reference, other!.id, txId)).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('a shared payment', () => {
  const commission = (percent: string) => vi.stubEnv('PAYMENT_PARTNER_COMMISSION_PERCENT', percent);

  it('asks for one transfer each, and is paid when both have arrived', async () => {
    commission('10');
    const { bill, reference } = await start({ payee: `user:${users.partner}` });
    await checkout.quote(reference, 'USDT');
    const all = await legs(reference);
    const partner = all.find((leg) => leg.recipient === 'PARTNER')!;
    const ours = all.find((leg) => leg.recipient === 'PLATFORM')!;
    expect(all).toHaveLength(2);
    expect(partner).toMatchObject({ address: THEIRS, amountIrt: 900_000n, recipientName: `partner ${RUN}` });
    expect(ours).toMatchObject({ address: OURS, amountIrt: 100_000n });

    send(THEIRS, units(partner.amountUnits));
    await sweepCryptoTransfers();
    expect(await paidAt(bill.id)).toBeNull();

    // The share that arrived is not asked for again, in this coin or another.
    await checkout.quote(reference, 'TRX');
    const now = await legs(reference);
    expect(now.filter((leg) => leg.recipient === 'PARTNER')).toHaveLength(1);
    send(OURS, units(now.find((leg) => leg.recipient === 'PLATFORM' && leg.status === 'WAITING')!.amountUnits));
    await sweepCryptoTransfers();
    expect(await paidAt(bill.id)).not.toBeNull();

    // Only our part is ours.
    const revenue = await prisma.revenueEntry.findFirstOrThrow({ where: { source: `payment:${reference}` } });
    expect(revenue.amount).toBe(100_000n);
    vi.unstubAllEnvs();
  });

  it('comes to us when the partner has added no wallet, and the books say what we owe', async () => {
    commission('10');
    const { reference } = await start({ payee: `user:${users.plain}` });
    await checkout.quote(reference, 'USDT');
    const [leg, ...more] = await legs(reference);
    expect(more).toHaveLength(0);
    expect(leg).toMatchObject({ recipient: 'PLATFORM', address: OURS, amountIrt: 1_000_000n });
    send(OURS, units(leg!.amountUnits));
    await sweepCryptoTransfers();
    const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { reference } });
    const entries = await prisma.ledgerEntry.findMany({ where: { transaction: { referenceId: intent.id } }, include: { account: true } });
    expect(entries.find((row) => row.account.code === 'liability:partner-payable')?.amount).toBe(900_000n);
    vi.unstubAllEnvs();
  });

  it('goes to the partner whole while no commission is set', async () => {
    commission('');
    const { bill, reference } = await start({ payee: `user:${users.partner}` });
    await checkout.quote(reference, 'USDT');
    const [leg, ...more] = await legs(reference);
    expect(more).toHaveLength(0);
    expect(leg).toMatchObject({ recipient: 'PARTNER', address: THEIRS });
    send(THEIRS, units(leg!.amountUnits));
    await sweepCryptoTransfers();
    expect(await paidAt(bill.id)).not.toBeNull();
    vi.unstubAllEnvs();
  });
});

describe('everything else that is paid for', () => {
  /** Pays whatever the page asks for, in USDT. */
  async function payAll(reference: string) {
    await checkout.quote(reference, 'USDT');
    const all = await legs(reference);
    for (const leg of all) send(leg.address, units(leg.amountUnits));
    await sweepCryptoTransfers();
    return all;
  }

  it('a shop order, whose seller is paid to their own wallet, with no card gateway at all', async () => {
    vi.stubEnv('PAYMENT_PARTNER_COMMISSION_PERCENT', '10');
    const live = { moderationStatus: 'APPROVED', state: 'OPEN', publishedAt: new Date() } as const;
    const shop = await prisma.business.create({
      data: { code: `C${RUN}`, slug: `crypto-${RUN}`, ownerId: users.partner!, name: `Shop ${RUN}`, summary: 'A shop for a test.', ...live },
    });
    const product = await prisma.product.create({
      data: { code: `Q${RUN}`, slug: `cup-${RUN}`, businessId: shop.id, title: 'Cup', summary: 'A cup for a test.', price: 500_000n, stock: 5, ...live },
    });
    await setShopOrdering(shop.id, true);
    await wallets.saveOwnPayee(users.partner!, 'shop', shop.id, { iban: null, wallets: { TRON: THEIRS }, password: PASSWORD });

    vi.stubEnv('PAYMENT_DRIVER', 'zibal');
    vi.stubEnv('ZIBAL_MERCHANT_ID', '');
    const delivery = { recipientName: 'B', recipientPhone: '09120000000', province: 'P', city: 'C', address: 'A' };
    const lines = [{ productId: product.id, quantity: 1 }];
    await expect(orders.checkout(users.plain!, lines, delivery, false)).rejects.toMatchObject({ statusCode: 503 });
    const [placed] = await orders.checkout(users.plain!, lines, delivery, true);
    await expect(orders.startPayment(users.plain!, placed!.id, 'http://localhost/return')).rejects.toMatchObject({ statusCode: 503 });

    const { reference } = await orders.startPayment(users.plain!, placed!.id, 'http://localhost/return', 'crypto');
    const all = await payAll(reference);
    expect(all.map((leg) => [leg.recipient, leg.address, leg.amountIrt]).sort()).toEqual([
      ['PARTNER', THEIRS, 450_000n],
      ['PLATFORM', OURS, 50_000n],
    ]);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: placed!.id } })).status).toBe('PAID');
    vi.unstubAllEnvs();
  });

  it('a plan, which is all ours', async () => {
    const items = [{ featureKey: 'user.project_bids', tier: 'PRO' as const }];
    // A new database has no prices yet, and what has none is not on sale.
    const unpriced = { tier: 'PRO' as const, feature: { key: 'user.project_bids' }, priceIrt: null };
    await prisma.planFeatureLevel.updateMany({ where: unpriced, data: { priceIrt: 100_000n } });
    const { reference, subscriptionId } = await subscriptions.checkout(
      users.plain!,
      { subject: 'USER', months: 1, items },
      'http://localhost/return',
      'crypto',
    );
    expect((await payAll(reference)).map((leg) => leg.address)).toEqual([OURS]);
    expect((await prisma.planSubscription.findUniqueOrThrow({ where: { id: subscriptionId } })).status).toBe('ACTIVE');
  });

  it('a place in a program', async () => {
    const { id, slug } = await prisma.program.create({
      data: { slug: `crypto-${RUN}`, title: `Course ${RUN}`, summary: 'A course.', kind: 'COURSE', status: 'OPEN', price: 300_000n, createdById: users.staff! },
    });
    const { payCode } = await programs.enroll(users.plain!, slug, { fullName: 'P', phone: '09120000000' }, true);
    const { reference } = await links.startPayment(payCode!, 'en', 'crypto');
    await payAll(reference);
    expect((await prisma.programEnrollment.findFirstOrThrow({ where: { programId: id } })).status).toBe('CONFIRMED');
  });
});

describe('changing where money goes', () => {
  it('takes the password, and only for what is theirs', async () => {
    const input = { iban: null, wallets: { TRON: OURS }, password: 'wrong' };
    await expect(wallets.saveOwnPayee(users.partner!, 'user', users.partner!, input)).rejects.toMatchObject({ statusCode: 403 });
    await expect(wallets.saveOwnPayee(users.plain!, 'user', users.partner!, { ...input, password: PASSWORD })).rejects.toMatchObject({ statusCode: 404 });
    await expect(wallets.saveCryptoSettings(users.staff!, { enabled: false, wallets: {} }, 'wrong')).rejects.toMatchObject({ statusCode: 403 });
    expect((await wallets.listOwnPayees(users.partner!))[0]!.wallets).toEqual({ TRON: THEIRS });

    // An app older than a network leaves it out, which must not remove it.
    const save = (change: Record<string, string>) =>
      wallets.saveOwnPayee(users.partner!, 'user', users.partner!, { iban: null, wallets: wallets.walletsSchema.parse(change), password: PASSWORD });
    const doge = 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L';
    await save({ DOGE: doge });
    await save({ TRON: THEIRS, BSC: '' });
    expect((await wallets.listOwnPayees(users.partner!))[0]!.wallets).toEqual({ TRON: THEIRS, DOGE: doge });
    await save({ DOGE: '' });
    expect((await wallets.listOwnPayees(users.partner!))[0]!.wallets).toEqual({ TRON: THEIRS });
  });

  it('finds a person by their full name, and says which networks they take', async () => {
    expect(await wallets.searchPayees(`partner ${RUN}`)).toContainEqual({
      kind: 'user',
      id: users.partner,
      name: `partner ${RUN}`,
      hasIban: false,
      networks: ['TRON'],
    });
  });

  it('refuses a mistyped address', () => {
    expect(wallets.walletsSchema.safeParse({ TRON: `${OURS.slice(0, -1)}x` }).success).toBe(false);
  });
});
