import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

/**
 * The double-entry ledger, against the real database.
 *
 * The rules worth defending: a balanced posting lands whole, an unbalanced
 * one is refused before anything is written, the books cannot be edited
 * through this module at all, and the trial balance is the proof that sums
 * to zero. The chart itself is global seed data and stays; every transaction
 * this suite posts is removed afterwards.
 */

const { prisma } = await import('../../config/database.js');
const ledger = await import('./ledger.service.js');
const { ACCOUNT_CODES, postTransaction, trialBalance, ensureAccounts, assertBalanced } = ledger;

const RUN = randomUUID().slice(0, 8);
const posted: string[] = [];

async function post(input: Parameters<typeof postTransaction>[0]) {
  const result = await postTransaction(input);
  posted.push(result.id);
  return result;
}

afterAll(async () => {
  await prisma.ledgerEntry.deleteMany({ where: { transactionId: { in: posted } } });
  await prisma.ledgerTransaction.deleteMany({ where: { id: { in: posted } } });
  await prisma.$disconnect();
});

describe('posting', () => {
  it('lands a balanced transaction with all its entries, in one go', async () => {
    const { id } = await post({
      memo: `test ${RUN}`,
      referenceType: 'test',
      referenceId: `bal-${RUN}`,
      occurredAt: new Date('2026-11-01T00:00:00Z'),
      entries: [
        { accountCode: ACCOUNT_CODES.gatewayClearing, direction: 'DEBIT', amount: 900_000n },
        { accountCode: ACCOUNT_CODES.revenueBusinessPlan, direction: 'CREDIT', amount: 900_000n },
      ],
    });

    const stored = await prisma.ledgerTransaction.findUniqueOrThrow({
      where: { id },
      include: { entries: { include: { account: true } } },
    });
    expect(stored.entries).toHaveLength(2);
    const byCode = Object.fromEntries(stored.entries.map((entry) => [entry.account.code, entry]));
    expect(byCode[ACCOUNT_CODES.gatewayClearing]).toMatchObject({ direction: 'DEBIT', amount: 900_000n });
    expect(byCode[ACCOUNT_CODES.revenueBusinessPlan]).toMatchObject({ direction: 'CREDIT', amount: 900_000n });
  });

  it('seeds the chart idempotently — twice is the same as once', async () => {
    await ensureAccounts();
    await ensureAccounts();
    const count = await prisma.ledgerAccount.count();
    expect(count).toBeGreaterThanOrEqual(ledger.CHART_OF_ACCOUNTS.length);
    const codes = await prisma.ledgerAccount.findMany({ select: { code: true } });
    expect(new Set(codes.map((c) => c.code)).size).toBe(codes.length);
  });

  it('refuses an unbalanced transaction and writes nothing', async () => {
    await expect(
      postTransaction({
        referenceType: 'test',
        referenceId: `unbal-${RUN}`,
        occurredAt: new Date(),
        entries: [
          { accountCode: ACCOUNT_CODES.gatewayClearing, direction: 'DEBIT', amount: 100n },
          { accountCode: ACCOUNT_CODES.revenueSoftware, direction: 'CREDIT', amount: 99n },
        ],
      }),
    ).rejects.toMatchObject({ statusCode: 422, code: 'LEDGER_UNBALANCED' });

    const leaked = await prisma.ledgerTransaction.count({
      where: { referenceType: 'test', referenceId: `unbal-${RUN}` },
    });
    expect(leaked).toBe(0);
  });

  it('refuses a single-entry transaction and non-positive amounts', async () => {
    expect(() =>
      assertBalanced([{ accountCode: ACCOUNT_CODES.cash, direction: 'DEBIT', amount: 5n }]),
    ).toThrow(expect.objectContaining({ code: 'LEDGER_INVALID' }));
    expect(() =>
      assertBalanced([
        { accountCode: ACCOUNT_CODES.cash, direction: 'DEBIT', amount: 0n },
        { accountCode: ACCOUNT_CODES.revenueSoftware, direction: 'CREDIT', amount: 0n },
      ]),
    ).toThrow(expect.objectContaining({ code: 'LEDGER_INVALID' }));
    expect(() =>
      assertBalanced([
        { accountCode: ACCOUNT_CODES.cash, direction: 'DEBIT', amount: -5n },
        { accountCode: ACCOUNT_CODES.revenueSoftware, direction: 'CREDIT', amount: -5n },
      ]),
    ).toThrow(expect.objectContaining({ code: 'LEDGER_INVALID' }));
  });

  it('composes with a caller transaction: a rollback discards the posting', async () => {
    const referenceId = `rollback-${RUN}`;
    await expect(
      prisma.$transaction(async (tx) => {
        await postTransaction(
          {
            referenceType: 'test',
            referenceId,
            occurredAt: new Date(),
            entries: [
              { accountCode: ACCOUNT_CODES.cash, direction: 'DEBIT', amount: 10n },
              { accountCode: ACCOUNT_CODES.equityOpening, direction: 'CREDIT', amount: 10n },
            ],
          },
          tx,
        );
        throw new Error('caller changed its mind');
      }),
    ).rejects.toThrow('caller changed its mind');

    expect(await prisma.ledgerTransaction.count({ where: { referenceId } })).toBe(0);
  });
});

describe('append-only', () => {
  it('exposes no way to change or remove what was posted', () => {
    // The whole defence is that there is no handle to grab: corrections are
    // reversing transactions, not edits. A future updateTransaction or
    // deleteTransaction export fails here, loudly, at the review it deserves.
    const exported = Object.keys(ledger);
    expect(exported.filter((name) => /update|delete|remove|edit|amend/i.test(name))).toEqual([]);
  });
});

describe('trial balance', () => {
  it('sums per account, and total debits equal total credits', async () => {
    const before = await trialBalance();
    expect(before.balanced).toBe(true);

    await post({
      memo: `tb-${RUN}`,
      referenceType: 'test',
      referenceId: `tb-${RUN}`,
      occurredAt: new Date(),
      entries: [
        { accountCode: ACCOUNT_CODES.gatewayClearing, direction: 'DEBIT', amount: 1_000_000n },
        { accountCode: ACCOUNT_CODES.revenueMarketplaceCommission, direction: 'CREDIT', amount: 80_000n },
        { accountCode: ACCOUNT_CODES.partnerPayable, direction: 'CREDIT', amount: 920_000n },
      ],
    });

    const after = await trialBalance();
    expect(after.balanced).toBe(true);
    expect(after.totalDebits - before.totalDebits).toBe(1_000_000n);
    expect(after.totalCredits - before.totalCredits).toBe(1_000_000n);

    const row = (report: typeof after, code: string) => report.accounts.find((account) => account.code === code)!;
    expect(row(after, ACCOUNT_CODES.gatewayClearing).debits - row(before, ACCOUNT_CODES.gatewayClearing).debits).toBe(
      1_000_000n,
    );
    expect(
      row(after, ACCOUNT_CODES.partnerPayable).credits - row(before, ACCOUNT_CODES.partnerPayable).credits,
    ).toBe(920_000n);
    expect(
      row(after, ACCOUNT_CODES.revenueMarketplaceCommission).credits -
        row(before, ACCOUNT_CODES.revenueMarketplaceCommission).credits,
    ).toBe(80_000n);
  });
});
