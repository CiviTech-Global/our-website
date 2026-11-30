import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * W6 — PaymentRequest generalised into invoices, against the real database.
 *
 * What must hold: an itemised invoice computes its own total (lines + VAT,
 * never a client-sent number), the pay-link status view shows the lines, the
 * one-line bill keeps working exactly as before, and paying an invoice flows
 * to paid exactly once — with the books posted for the stream staff chose.
 */

const { prisma } = await import('../../config/database.js');
const invoices = await import('./payment-request.service.js');
const { confirmByReference } = await import('./confirmation.service.js');
const { paymentRequestCreateSchema } = await import('../../validators/payments.schema.js');
const { ACCOUNT_CODES } = await import('../ledger/ledger.service.js');
const { emailLookupHash } = await import('../auth.service.js');

const RUN = randomUUID().slice(0, 8);
const userIds: string[] = [];
const requestCodes: string[] = [];

async function makeStaff(tag: string) {
  const email = `invoice-${RUN}-${tag}@test.invalid`;
  const user = await prisma.user.create({
    data: {
      email,
      emailHash: emailLookupHash(email),
      password: 'x',
      firstName: 'I',
      lastName: 'V',
      username: `invoice${RUN}${tag}`,
      role: 'ADMIN',
      permissions: ['billing'],
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user;
}

afterAll(async () => {
  const requests = await prisma.paymentRequest.findMany({
    where: { code: { in: requestCodes } },
    select: { id: true },
  });
  const requestIds = requests.map((request) => request.id);
  const intents = await prisma.paymentIntent.findMany({
    where: { paymentRequestId: { in: requestIds } },
    select: { id: true, reference: true },
  });
  const transactions = await prisma.ledgerTransaction.findMany({
    where: { referenceType: 'payment_intent', referenceId: { in: intents.map((intent) => intent.id) } },
    select: { id: true },
  });
  await prisma.ledgerEntry.deleteMany({ where: { transactionId: { in: transactions.map((t) => t.id) } } });
  await prisma.ledgerTransaction.deleteMany({ where: { id: { in: transactions.map((t) => t.id) } } });
  await prisma.revenueEntry.deleteMany({
    where: { source: { in: intents.map((intent) => `payment:${intent.reference}`) } },
  });
  await prisma.paymentIntent.deleteMany({ where: { paymentRequestId: { in: requestIds } } });
  await prisma.paymentRequest.deleteMany({ where: { id: { in: requestIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.$disconnect();
});

describe('issuing an invoice', () => {
  it('computes the total from the lines plus VAT — never from the client', async () => {
    const staff = await makeStaff('a');
    const created = await invoices.createPaymentRequest(staff.id, {
      title: `فاکتور نرم‌افزار ${RUN}`,
      currency: 'IRT',
      revenueStream: 'SOFTWARE',
      vatAmount: 27_000n,
      items: [
        { description: 'طراحی سایت', quantity: 1, unitAmount: 200_000n },
        { description: 'ساعت پشتیبانی', quantity: 3, unitAmount: 10_000n },
      ],
    });
    requestCodes.push(created.code);

    // 200,000 + 3×10,000 + 27,000 VAT
    expect(created.amount).toBe('257000');

    const status = await invoices.paymentRequestStatus(created.code);
    expect(status.amount).toBe('257000');
    expect(status.vatAmount).toBe('27000');
    expect(status.subtotal).toBe('230000');
    expect(status.items).toEqual([
      { description: 'طراحی سایت', quantity: 1, unitAmount: '200000', lineTotal: '200000' },
      { description: 'ساعت پشتیبانی', quantity: 3, unitAmount: '10000', lineTotal: '30000' },
    ]);
    expect(status.paid).toBe(false);
  });

  it('keeps the one-line bill working exactly as before', async () => {
    const staff = await makeStaff('b');
    const created = await invoices.createPaymentRequest(staff.id, {
      title: `جلسه مشاوره ${RUN}`,
      amount: 90_000n,
      currency: 'IRT',
    });
    requestCodes.push(created.code);

    const status = await invoices.paymentRequestStatus(created.code);
    expect(status.amount).toBe('90000');
    expect(status.vatAmount).toBeNull();
    expect(status.items).toEqual([]);
  });

  it('refuses an amount that is missing or not positive', async () => {
    const staff = await makeStaff('c');
    await expect(
      invoices.createPaymentRequest(staff.id, { title: `بدون مبلغ ${RUN}`, currency: 'IRT' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('the create validator', () => {
  const base = { title: 'فاکتور خدمات' };

  it('accepts either a plain amount or itemised lines, never both, never neither', () => {
    expect(paymentRequestCreateSchema.safeParse({ ...base, amount: '1000' }).success).toBe(true);
    expect(
      paymentRequestCreateSchema.safeParse({ ...base, items: [{ description: 'کار', unitAmount: '1000' }] }).success,
    ).toBe(true);
    expect(
      paymentRequestCreateSchema.safeParse({
        ...base,
        amount: '1000',
        items: [{ description: 'کار', unitAmount: '1000' }],
      }).success,
    ).toBe(false);
    expect(paymentRequestCreateSchema.safeParse(base).success).toBe(false);
  });

  it('only accepts VAT on an itemised invoice', () => {
    expect(paymentRequestCreateSchema.safeParse({ ...base, amount: '1000', vatAmount: '90' }).success).toBe(false);
    expect(
      paymentRequestCreateSchema.safeParse({
        ...base,
        items: [{ description: 'کار', unitAmount: '1000' }],
        vatAmount: '90',
      }).success,
    ).toBe(true);
  });
});

describe('paying an invoice', () => {
  it('flows to paid exactly once, and books the stream staff chose', async () => {
    const staff = await makeStaff('d');
    const created = await invoices.createPaymentRequest(staff.id, {
      title: `کمیسیون بیمه ${RUN}`,
      currency: 'IRT',
      revenueStream: 'INSURANCE_COMMISSION',
      items: [{ description: 'کمیسیون بیمه‌نامه', quantity: 1, unitAmount: 480_000n }],
    });
    requestCodes.push(created.code);

    const started = await invoices.startPayment(created.code);
    expect(started.reference).toBeTruthy();

    const confirmed = await invoices.confirmPayment(started.reference!);
    expect(confirmed.status).toBe('SUCCEEDED');

    const status = await invoices.paymentRequestStatus(created.code);
    expect(status.paid).toBe(true);

    // The books: one balanced posting to the chosen stream, one revenue row.
    const intent = await prisma.paymentIntent.findFirstOrThrow({
      where: { reference: started.reference! },
      select: { id: true },
    });
    const transactions = await prisma.ledgerTransaction.findMany({
      where: { referenceType: 'payment_intent', referenceId: intent.id },
      include: { entries: { include: { account: true } } },
    });
    expect(transactions).toHaveLength(1);
    const byCode = Object.fromEntries(transactions[0].entries.map((e) => [e.account.code, e]));
    expect(byCode[ACCOUNT_CODES.gatewayClearing]).toMatchObject({ direction: 'DEBIT', amount: 480_000n });
    expect(byCode[ACCOUNT_CODES.revenueInsuranceCommission]).toMatchObject({ direction: 'CREDIT', amount: 480_000n });

    const revenue = await prisma.revenueEntry.findMany({ where: { source: `payment:${started.reference}` } });
    expect(revenue).toHaveLength(1);
    expect(revenue[0]).toMatchObject({ stream: 'INSURANCE_COMMISSION', amount: 480_000n });

    // A duplicate confirm through the shared dispatcher changes nothing.
    await confirmByReference(started.reference!);
    expect(
      await prisma.ledgerTransaction.count({
        where: { referenceType: 'payment_intent', referenceId: intent.id },
      }),
    ).toBe(1);
    expect(await prisma.revenueEntry.count({ where: { source: `payment:${started.reference}` } })).toBe(1);
  });

  it('refuses to start paying an invoice that is already paid', async () => {
    const staff = await makeStaff('e');
    const created = await invoices.createPaymentRequest(staff.id, {
      title: `پرداخت‌شده ${RUN}`,
      amount: 10_000n,
      currency: 'IRT',
    });
    requestCodes.push(created.code);

    const started = await invoices.startPayment(created.code);
    await invoices.confirmPayment(started.reference!);

    await expect(invoices.startPayment(created.code)).rejects.toMatchObject({ statusCode: 409 });
  });
});
