import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Temporary payment pages, programs with paid registration, and staff control
 * of two-factor sign-in, against the real database and the sandbox gateway.
 */

const { prisma } = await import('../config/database.js');
const links = await import('./payment/payment-request.service.js');
const programs = await import('./programs.service.js');
const mfa = await import('./mfa.service.js');
const { emailLookupHash } = await import('./auth.service.js');
const { programCreateSchema, programUpdateSchema } = await import('../validators/programs.schema.js');

const RUN = randomUUID().slice(0, 8);
const PDF = { originalName: 'قرارداد.pdf', buffer: Buffer.from('%PDF-1.4 test') };
const users: Record<string, string> = {};
const programIds: string[] = [];
const linkIds: string[] = [];

async function user(tag: string, role: 'USER' | 'ADMIN' | 'SUPER_ADMIN' = 'USER') {
  const email = `links-${RUN}-${tag}@test.invalid`;
  const row = await prisma.user.create({
    data: { email, emailHash: emailLookupHash(email), password: 'x', firstName: 'L', lastName: tag, username: `links${RUN}${tag}`, role },
    select: { id: true },
  });
  users[tag] = row.id;
}

async function link(extra: Partial<Parameters<typeof links.createPaymentRequest>[1]> = {}, files = [PDF]) {
  const created = await links.createPaymentRequest(
    users.staff!,
    { title: `Link ${RUN}`, description: 'terms', amount: 50_000n, currency: 'IRT', expiresInHours: 48, ...extra },
    files,
  );
  linkIds.push(created.id);
  return created;
}

async function program(extra: Record<string, unknown> = {}) {
  const input = programCreateSchema.parse({
    kind: 'COURSE',
    format: 'ONLINE',
    status: 'OPEN',
    title: `Course ${RUN}`,
    summary: 'A course written for a test.',
    price: '250000',
    ...extra,
  });
  const created = await programs.createProgram(users.staff!, input, null);
  programIds.push(created.id);
  return created;
}

const PERSON = { fullName: 'Student', phone: '09120000000' };
const expire = (where: { id?: string; code?: string }) =>
  prisma.paymentRequest.update({ where: where as { id: string }, data: { expiresAt: new Date(Date.now() - 1000) } });
const pay = async (code: string) => (await links.startPayment(code)).reference!;

beforeAll(async () => {
  await user('staff', 'SUPER_ADMIN');
  await user('admin', 'ADMIN');
  await user('a');
  await user('b');
  await user('c');
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  const ids = Object.values(users);
  const { removeFile } = await import('./attachment.service.js');
  const files = await prisma.paymentRequestFile.findMany({ where: { paymentRequest: { createdById: { in: ids } } }, select: { storedName: true } });
  await Promise.all(files.map((file) => removeFile(file.storedName)));
  const intents = await prisma.paymentIntent.findMany({
    where: { paymentRequest: { createdById: { in: ids } } },
    select: { id: true, reference: true },
  });
  const posted = { referenceType: 'payment_intent', referenceId: { in: intents.map((intent) => intent.id) } };
  await prisma.ledgerEntry.deleteMany({ where: { transaction: posted } });
  await prisma.ledgerTransaction.deleteMany({ where: posted });
  await prisma.revenueEntry.deleteMany({ where: { source: { in: intents.map((intent) => `payment:${intent.reference}`) } } });
  await prisma.programEnrollment.deleteMany({ where: { programId: { in: programIds } } });
  await prisma.program.deleteMany({ where: { id: { in: programIds } } });
  await prisma.paymentRequest.deleteMany({ where: { createdById: { in: ids } } });
  await prisma.marketplaceAuditEntry.deleteMany({ where: { actorId: { in: ids } } });
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('a temporary payment page', () => {
  it('shows its description and documents, and serves them, while it works', async () => {
    const { code } = await link();
    const page = await links.paymentRequestStatus(code);
    expect(page).toMatchObject({ state: 'ACTIVE', description: 'terms', allowUploads: false });
    expect(page.files).toHaveLength(1);
    expect(page.files[0]).not.toHaveProperty('storedName');
    const file = await links.openPublicFile(code, page.files[0]!.id);
    file.object.stream.resume();
    expect(file.originalName).toBe('قرارداد.pdf');
  });

  it('takes files from the customer only when staff allowed it', async () => {
    const closed = await link();
    await expect(links.addCustomerFiles(closed.code, [PDF])).rejects.toMatchObject({ statusCode: 403 });

    const open = await link({ allowUploads: true });
    const page = await links.addCustomerFiles(open.code, [PDF]);
    expect(page.files.map((file) => file.fromCustomer)).toEqual([false, true]);
    expect((await links.getPaymentRequest(open.id)).files).toHaveLength(2);
  });

  it('refuses a file that is not what it says it is', async () => {
    const { code } = await link({ allowUploads: true });
    const fake = { originalName: 'x.pdf', buffer: Buffer.from('<script>') };
    await expect(links.addCustomerFiles(code, [fake])).rejects.toMatchObject({ statusCode: 415 });
  });

  it('closes completely when its time is up, and staff can open it again', async () => {
    const { id, code } = await link({ allowUploads: true });
    const fileId = (await links.paymentRequestStatus(code)).files[0]!.id;
    await expire({ id });

    expect(await links.paymentRequestStatus(code)).toMatchObject({ state: 'EXPIRED', description: null, files: [], allowUploads: false });
    await expect(links.startPayment(code)).rejects.toMatchObject({ statusCode: 410 });
    await expect(links.addCustomerFiles(code, [PDF])).rejects.toMatchObject({ statusCode: 410 });
    await expect(links.openPublicFile(code, fileId)).rejects.toMatchObject({ statusCode: 410 });

    expect(await links.updatePaymentRequest(users.staff!, id, { expiresInHours: 24 })).toMatchObject({ state: 'ACTIVE' });
    expect((await links.paymentRequestStatus(code)).files).toHaveLength(1);
  });

  it('records a payment that was already at the gateway when the time ran out', async () => {
    const { id, code } = await link();
    const reference = await pay(code);
    await expire({ id });
    expect(await links.confirmPayment(reference)).toMatchObject({ status: 'SUCCEEDED' });
    expect(await links.paymentRequestStatus(code)).toMatchObject({ state: 'PAID', paid: true, amount: '50000' });
    await expect(links.updatePaymentRequest(users.staff!, id, { cancelled: true })).rejects.toMatchObject({ statusCode: 409 });
  });

  it('finishes a confirmation that stopped after the gateway said yes', async () => {
    const { code } = await link();
    const reference = await pay(code);
    await prisma.paymentIntent.update({ where: { reference }, data: { status: 'SUCCEEDED', settledAt: new Date() } });
    await links.confirmPayment(reference);
    expect((await links.paymentRequestStatus(code)).paid).toBe(true);
  });

  it('cannot be paid once cancelled, and filters by state together with a search', async () => {
    const { id, code } = await link({ customerName: `Buyer ${RUN}` });
    await links.updatePaymentRequest(users.staff!, id, { cancelled: true });
    await expect(links.startPayment(code)).rejects.toMatchObject({ statusCode: 410 });
    const query = { page: 1, pageSize: 50, search: `Buyer ${RUN}` };
    expect((await links.listPaymentRequests({ ...query, state: 'CANCELLED' })).items.map((row) => row.id)).toEqual([id]);
    expect((await links.listPaymentRequests({ ...query, state: 'ACTIVE' })).items).toEqual([]);
  });
});

describe('changing a link after it was made', () => {
  it('corrects the text and the price, and remembers who did it', async () => {
    const { id, code } = await link();
    const changed = await links.updatePaymentRequest(users.staff!, id, { title: `Right ${RUN}`, amount: 70_000n, description: '' });
    expect(changed).toMatchObject({ title: `Right ${RUN}`, amount: '70000', description: null, priceOpen: true });
    expect(changed.history).toMatchObject([
      { action: 'payment_link.edited', by: 'L staff', meta: { amountFrom: '50000', amountTo: '70000' } },
    ]);
    expect(await links.paymentRequestStatus(code)).toMatchObject({ amount: '70000' });
  });

  it('keeps the price once a payment has begun, and the text can still change', async () => {
    const { id, code } = await link();
    await pay(code);
    await expect(links.updatePaymentRequest(users.staff!, id, { amount: 70_000n })).rejects.toMatchObject({ statusCode: 409 });
    expect(await links.updatePaymentRequest(users.staff!, id, { amount: 50_000n, title: `Text ${RUN}` })).toMatchObject({ title: `Text ${RUN}`, priceOpen: false });
  });

  it('opens the price again when the attempt failed', async () => {
    const { id, code } = await link();
    const reference = await pay(code);
    await prisma.paymentIntent.updateMany({ where: { reference }, data: { status: 'FAILED' } });
    expect(await links.updatePaymentRequest(users.staff!, id, { amount: 70_000n })).toMatchObject({ amount: '70000' });
  });

  it('keeps what was paid for as it was, with a receipt', async () => {
    const { id, code } = await link();
    const reference = await pay(code);
    expect((await links.paymentRequestStatus(code)).receipt).toBeNull();
    await links.confirmPayment(reference);
    expect((await links.paymentRequestStatus(code)).receipt).toBe(reference);

    const staff = users.staff!;
    await expect(links.updatePaymentRequest(staff, id, { title: 'Something else' })).rejects.toMatchObject({ statusCode: 409 });
    const file = (await links.getPaymentRequest(id)).files[0]!;
    await expect(links.removeRequestFile(staff, id, file.id)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('knows when the customer first opened it', async () => {
    const { id, code } = await link();
    expect((await links.getPaymentRequest(id)).openedAt).toBeNull();
    await links.markOpened(code);
    const first = (await links.getPaymentRequest(id)).openedAt;
    expect(first).toBeInstanceOf(Date);
    await links.markOpened(code);
    expect((await links.getPaymentRequest(id)).openedAt).toEqual(first);
  });
});

describe('coming back from the gateway', () => {
  it('returns to the page in the language it was left in', async () => {
    const { code } = await link();
    expect((await links.startPayment(code, 'en')).redirectUrl).toContain('/en/pay?code=');
    expect((await links.startPayment(code)).redirectUrl).not.toContain('/en/');
  });
});

describe('programs', () => {
  it('stay off the public pages until opened', async () => {
    const { id, slug } = await program({ status: 'DRAFT' });
    await expect(programs.getPublic(slug)).rejects.toMatchObject({ statusCode: 404 });
    await expect(programs.enroll(users.a!, slug, PERSON)).rejects.toMatchObject({ statusCode: 404 });
    await programs.updateProgram(id, programUpdateSchema.parse({ status: 'OPEN' }), null);
    expect(await programs.getPublic(slug)).toMatchObject({ canRegister: true, price: '250000', seatsLeft: null });
  });

  it('changes only what an edit sends', async () => {
    const { id, slug } = await program({ instructor: 'Teacher', capacity: 5, startsAt: '2027-01-10' });
    await programs.updateProgram(id, programUpdateSchema.parse({ title: `Renamed ${RUN}` }), null);
    expect(await programs.getPublic(slug)).toMatchObject({ instructor: 'Teacher', capacity: 5, price: '250000' });
    await programs.updateProgram(id, programUpdateSchema.parse({ instructor: '', capacity: null }), null);
    expect(await programs.getPublic(slug)).toMatchObject({ instructor: null, capacity: null });
  });

  it('confirm a free registration on the spot, once', async () => {
    const { slug } = await program({ price: '0' });
    expect(await programs.enroll(users.a!, slug, PERSON)).toEqual({ status: 'CONFIRMED', payCode: null });
    await expect(programs.enroll(users.a!, slug, PERSON)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('confirm a paid registration when it is paid, and book the fee as training', async () => {
    const { id, slug } = await program();
    const first = await programs.enroll(users.a!, slug, PERSON);
    expect(first.status).toBe('PENDING_PAYMENT');
    // Pressing register twice is one bill.
    expect((await programs.enroll(users.a!, slug, PERSON)).payCode).toBe(first.payCode);

    const reference = await pay(first.payCode!);
    await links.confirmPayment(reference);
    await links.confirmPayment(reference);
    const mine = (await programs.listMine(users.a!)).find((row) => row.program.id === id);
    expect(mine).toMatchObject({ status: 'CONFIRMED', paid: true, lapsed: false });
    expect(await prisma.revenueEntry.findMany({ where: { source: `payment:${reference}` }, select: { stream: true, amount: true } })).toEqual([
      { stream: 'TRAINING', amount: 250_000n },
    ]);
    await expect(programs.cancelMine(users.a!, mine!.id)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('give the last seat to one person, and give it back when the bill lapses', async () => {
    const { slug } = await program({ capacity: 1 });
    const results = await Promise.allSettled([programs.enroll(users.a!, slug, PERSON), programs.enroll(users.b!, slug, PERSON)]);
    const won = results.filter((result) => result.status === 'fulfilled');
    expect(won).toHaveLength(1);
    expect(await programs.getPublic(slug)).toMatchObject({ seatsLeft: 0, canRegister: false });

    const code = (won[0] as PromiseFulfilledResult<{ payCode: string | null }>).value.payCode!;
    await expire({ code });
    expect((await programs.enroll(users.c!, slug, PERSON)).status).toBe('PENDING_PAYMENT');
  });

  it('open the same bill again for somebody whose time ran out', async () => {
    const { slug } = await program();
    const first = await programs.enroll(users.b!, slug, PERSON);
    await expire({ code: first.payCode! });
    await expect(links.startPayment(first.payCode!)).rejects.toMatchObject({ statusCode: 410 });
    expect((await programs.enroll(users.b!, slug, PERSON)).payCode).toBe(first.payCode);
  });

  it('take no paid registration through the test merchant in production', async () => {
    const { slug } = await program();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('PAYMENT_DRIVER', 'zibal');
    vi.stubEnv('PAYMENT_ALLOW_SANDBOX', '');
    vi.stubEnv('ZIBAL_MERCHANT_ID', 'zibal');
    await expect(programs.enroll(users.c!, slug, PERSON)).rejects.toMatchObject({ statusCode: 503 });
  });

  it('withdraw the bill when staff confirm or cancel by hand, and keep the record', async () => {
    const { id, slug } = await program();
    const { payCode } = await programs.enroll(users.c!, slug, PERSON);
    const row = (await programs.listEnrollments(id, { page: 1, pageSize: 20 })).items[0]!;
    await programs.decideEnrollment(users.staff!, row.id, 'CONFIRMED');
    await expect(links.startPayment(payCode!)).rejects.toMatchObject({ statusCode: 410 });
    await programs.decideEnrollment(users.staff!, row.id, 'CANCELLED');
    await expect(programs.removeProgram(id)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('refuse registration after the closing day', async () => {
    const { slug } = await program({ registrationClosesAt: '2026-01-01' });
    await expect(programs.enroll(users.a!, slug, PERSON)).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('two-factor sign-in, set by staff', () => {
  const admin = () => ({ userId: users.admin!, role: 'ADMIN' });
  const owner = () => ({ userId: users.staff!, role: 'SUPER_ADMIN' });
  const version = async (id: string) => (await prisma.user.findUniqueOrThrow({ where: { id }, select: { tokenVersion: true } })).tokenVersion;

  it('requires it: sessions end and the next sign-in sets it up', async () => {
    const before = await version(users.a!);
    expect(await mfa.signInStep(users.a!)).toBeNull();
    expect(await mfa.setByStaff(admin(), users.a!, 'require')).toEqual({ mfaEnabled: false, mfaRequired: true });
    expect(await version(users.a!)).toBeGreaterThan(before);
    expect(await mfa.signInStep(users.a!)).toBe('setup');
  });

  it('lets somebody who lost their phone back in, and keeps the requirement', async () => {
    await prisma.user.update({ where: { id: users.a! }, data: { mfaSecret: 'JBSWY3DPEHPK3PXP', mfaEnabledAt: new Date(), mfaRecoveryCodes: ['x'] } });
    expect(await mfa.signInStep(users.a!)).toBe('code');
    // Required by staff, so the member cannot take it off alone.
    await expect(mfa.disable(users.a!, '000000')).rejects.toMatchObject({ statusCode: 403 });
    await mfa.setByStaff(admin(), users.a!, 'reset');
    expect(await mfa.signInStep(users.a!)).toBe('setup');
    await mfa.setByStaff(admin(), users.a!, 'off');
    expect(await mfa.signInStep(users.a!)).toBeNull();
    expect(await prisma.user.findUniqueOrThrow({ where: { id: users.a! }, select: { mfaSecret: true, mfaRecoveryCodes: true } })).toEqual({
      mfaSecret: null,
      mfaRecoveryCodes: [],
    });
    expect(await prisma.marketplaceAuditEntry.count({ where: { targetId: users.a!, action: { startsWith: 'user.mfa_' } } })).toBe(3);
  });

  it('keeps staff accounts for the super admin, and nobody does their own', async () => {
    await expect(mfa.setByStaff(admin(), users.staff!, 'off')).rejects.toMatchObject({ statusCode: 403 });
    await expect(mfa.setByStaff(admin(), users.admin!, 'off')).rejects.toMatchObject({ statusCode: 403 });
    await expect(mfa.setByStaff(owner(), users.staff!, 'off')).rejects.toMatchObject({ statusCode: 403 });
    await expect(mfa.setByStaff(owner(), users.admin!, 'require')).resolves.toMatchObject({ mfaRequired: true });
  });
});
