import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * Payment → books, against the real database.
 *
 * The property that matters: a settled PaymentIntent produces exactly one
 * balanced ledger transaction and one RevenueEntry — however many times
 * confirmation runs, and however concurrent the callers are. Confirmation is
 * deliberately invoked from the gateway callback, the return page and any
 * refreshed tab, so "twice" is the normal case, not the edge case.
 *
 * The subscription path is exercised end-to-end through confirmByReference
 * with the sandbox driver; the dispatch itself (ORDER, PAYMENT_REQUEST) is
 * the same seam, and the payment-request flow has its own suite
 * (invoice.service.test.ts).
 */

const { prisma } = await import('../../config/database.js');
const { confirmByReference } = await import('./confirmation.service.js');
const { postSettlementForReference } = await import('./settlement.service.js');
const { ACCOUNT_CODES } = await import('../ledger/ledger.service.js');
const { emailLookupHash } = await import('../auth.service.js');

const RUN = randomUUID().slice(0, 8);
const userIds: string[] = [];
const subscriptionIds: string[] = [];
const references: string[] = [];

async function makeUser(tag: string) {
  const email = `settle-${RUN}-${tag}@test.invalid`;
  const user = await prisma.user.create({
    data: {
      email,
      emailHash: emailLookupHash(email),
      password: 'x',
      firstName: 'S',
      lastName: 'T',
      username: `settle${RUN}${tag}`,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

/** A pending USER-plan subscription with a sandbox intent at the gateway. */
async function makeSubscriptionPayment(amount: bigint) {
  const payer = await makeUser(`p${subscriptionIds.length}`);
  const subscription = await prisma.planSubscription.create({
    data: {
      code: `SUB-${RUN}-${subscriptionIds.length}`,
      subject: 'USER',
      userId: payer.id,
      status: 'PENDING_PAYMENT',
      source: 'PURCHASE',
      months: 1,
      total: amount,
      currency: 'IRT',
    },
    select: { id: true },
  });
  subscriptionIds.push(subscription.id);

  const reference = `sbx-succeed-${randomUUID()}`;
  await prisma.paymentIntent.create({
    data: {
      purpose: 'SUBSCRIPTION',
      subscriptionId: subscription.id,
      payerUserId: payer.id,
      driver: 'sandbox',
      status: 'PENDING',
      amount,
      currency: 'IRT',
      reference,
    },
  });
  references.push(reference);
  return { payer, subscriptionId: subscription.id, reference, amount };
}

async function postingsFor(reference: string) {
  const intent = await prisma.paymentIntent.findFirstOrThrow({ where: { reference }, select: { id: true } });
  const transactions = await prisma.ledgerTransaction.findMany({
    where: { referenceType: 'payment_intent', referenceId: intent.id },
    include: { entries: { include: { account: true } } },
  });
  const revenue = await prisma.revenueEntry.findMany({ where: { source: `payment:${reference}` } });
  return { intentId: intent.id, transactions, revenue };
}

afterAll(async () => {
  const intents = await prisma.paymentIntent.findMany({
    where: { reference: { in: references } },
    select: { id: true },
  });
  const intentIds = intents.map((intent) => intent.id);
  const transactions = await prisma.ledgerTransaction.findMany({
    where: { referenceType: 'payment_intent', referenceId: { in: intentIds } },
    select: { id: true },
  });
  await prisma.ledgerEntry.deleteMany({ where: { transactionId: { in: transactions.map((t) => t.id) } } });
  await prisma.ledgerTransaction.deleteMany({ where: { id: { in: transactions.map((t) => t.id) } } });
  await prisma.revenueEntry.deleteMany({ where: { source: { in: references.map((r) => `payment:${r}`) } } });
  await prisma.paymentIntent.deleteMany({ where: { id: { in: intentIds } } });
  await prisma.planSubscription.deleteMany({ where: { id: { in: subscriptionIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe('settlement posting', () => {
  it('posts a balanced transaction and a revenue entry when a subscription payment settles', async () => {
    const { payer, reference, amount } = await makeSubscriptionPayment(250_000n);

    const result = await confirmByReference(reference);
    expect(result.status).toBe('SUCCEEDED');

    const { transactions, revenue } = await postingsFor(reference);
    expect(transactions).toHaveLength(1);
    const entries = transactions[0].entries;
    expect(entries).toHaveLength(2);
    const byCode = Object.fromEntries(entries.map((entry) => [entry.account.code, entry]));
    expect(byCode[ACCOUNT_CODES.gatewayClearing]).toMatchObject({ direction: 'DEBIT', amount });
    expect(byCode[ACCOUNT_CODES.revenueUserPlan]).toMatchObject({ direction: 'CREDIT', amount });
    expect(transactions[0].entries.reduce((s, e) => (e.direction === 'DEBIT' ? s + e.amount : s - e.amount), 0n)).toBe(0n);

    expect(revenue).toHaveLength(1);
    expect(revenue[0]).toMatchObject({ stream: 'USER_PLAN', amount, userId: payer.id });
  });

  it('does not double-post on a duplicate confirmation', async () => {
    const { reference, amount } = await makeSubscriptionPayment(120_000n);

    await confirmByReference(reference);
    await confirmByReference(reference);
    await confirmByReference(reference);

    const { transactions, revenue } = await postingsFor(reference);
    expect(transactions).toHaveLength(1);
    expect(revenue).toHaveLength(1);
    expect(revenue[0].amount).toBe(amount);
  });

  it('does not double-post when two confirmations race', async () => {
    const { reference } = await makeSubscriptionPayment(75_000n);

    const results = await Promise.allSettled([confirmByReference(reference), confirmByReference(reference)]);
    // At least one caller must succeed; the other may either confirm or fail
    // on the raced gateway verify — what must never happen is two postings.
    expect(results.some((r) => r.status === 'fulfilled')).toBe(true);

    // Heal-then-read: whatever happened above, one more confirm must find
    // the settled intent and leave exactly one posting behind.
    await confirmByReference(reference);
    const { transactions, revenue } = await postingsFor(reference);
    expect(transactions).toHaveLength(1);
    expect(revenue).toHaveLength(1);
  });

  it('posts nothing for an intent that has not succeeded', async () => {
    const { reference } = await makeSubscriptionPayment(50_000n);
    // Directly, without confirming: the intent is still PENDING.
    await postSettlementForReference(reference);

    const { transactions, revenue } = await postingsFor(reference);
    expect(transactions).toHaveLength(0);
    expect(revenue).toHaveLength(0);
  });
});
