import type { LedgerAccountType, LedgerDirection } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../middleware/errorHandler.js';

/**
 * The double-entry ledger.
 *
 * Every money movement is a transaction of entries whose debits equal
 * credits, enforced HERE — the database stores the rows but has no opinion
 * about balance (see the note on LedgerEntry in the schema). The books are
 * append-only: this module deliberately exports no update or delete, and a
 * mistake is corrected by posting a reversing transaction, never by editing
 * one. See business-systems/07-payments-and-ledger.md §3.
 *
 * Amounts are positive BigInt minor units (IRT); the direction carries the
 * sign. Balances are sums of entries — there is no cached balance column to
 * drift from the truth.
 */

/** Anything that can run the ledger's queries: the client, or a transaction. */
type Db = Pick<typeof prisma, 'ledgerAccount' | 'ledgerTransaction' | 'ledgerEntry'>;

/** Stable account codes. An interface: renaming one is a data migration. */
export const ACCOUNT_CODES = {
  cash: 'asset:cash',
  gatewayClearing: 'asset:gateway-clearing',
  cryptoWallets: 'asset:crypto-wallets',
  partnerPayable: 'liability:partner-payable',
  revenueBusinessPlan: 'revenue:business-plan',
  revenueUserPlan: 'revenue:user-plan',
  revenueMarketplaceCommission: 'revenue:marketplace-commission',
  revenueConsultationCommission: 'revenue:consultation-commission',
  revenueFreelanceFee: 'revenue:freelance-fee',
  revenueBoost: 'revenue:boost',
  revenueInsuranceCommission: 'revenue:insurance-commission',
  revenueSoftware: 'revenue:software',
  revenueTraining: 'revenue:training',
  equityOpening: 'equity:opening',
} as const;

export type AccountCode = (typeof ACCOUNT_CODES)[keyof typeof ACCOUNT_CODES];

/** The minimal chart. Seeded idempotently; extending it is adding a row here. */
export const CHART_OF_ACCOUNTS: ReadonlyArray<{ code: AccountCode; name: string; type: LedgerAccountType }> = [
  { code: ACCOUNT_CODES.cash, name: 'صندوق / بانک', type: 'ASSET' },
  { code: ACCOUNT_CODES.gatewayClearing, name: 'دریافتنی درگاه پرداخت', type: 'ASSET' },
  { code: ACCOUNT_CODES.cryptoWallets, name: 'کیف پول‌های رمزارز', type: 'ASSET' },
  { code: ACCOUNT_CODES.partnerPayable, name: 'پرداختنی به شرکا', type: 'LIABILITY' },
  { code: ACCOUNT_CODES.revenueBusinessPlan, name: 'درآمد پلن کسب‌وکار', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueUserPlan, name: 'درآمد پلن کاربری', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueMarketplaceCommission, name: 'درآمد کمیسیون فروشگاه', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueConsultationCommission, name: 'درآمد کمیسیون مشاوره', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueFreelanceFee, name: 'درآمد کارمزد فریلنس', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueBoost, name: 'درآمد بوست', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueInsuranceCommission, name: 'درآمد کمیسیون بیمه', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueSoftware, name: 'درآمد نرم‌افزار', type: 'REVENUE' },
  { code: ACCOUNT_CODES.revenueTraining, name: 'درآمد دوره و کارآموزی', type: 'REVENUE' },
  { code: ACCOUNT_CODES.equityOpening, name: 'حقوق صاحبان سهام — افتتاحیه', type: 'EQUITY' },
];

/**
 * Make sure the chart exists. Upserts keyed on the unique code, so calling it
 * before every posting is safe and a fresh environment heals itself.
 */
export async function ensureAccounts(db: Db = prisma): Promise<void> {
  for (const account of CHART_OF_ACCOUNTS) {
    await db.ledgerAccount.upsert({ where: { code: account.code }, create: account, update: {} });
  }
}

export interface PostingEntry {
  accountCode: AccountCode;
  direction: LedgerDirection;
  /** Positive minor units; the direction carries the sign. */
  amount: bigint;
}

export interface PostTransactionInput {
  memo?: string;
  /** What produced it — 'payment_intent', 'manual', … plus that row's id. */
  referenceType?: string;
  referenceId?: string;
  occurredAt: Date;
  entries: PostingEntry[];
}

/** The balance rule, checked before anything is written. Pure, so it is testable alone. */
export function assertBalanced(entries: PostingEntry[]): void {
  if (entries.length < 2) {
    throw new AppError('A ledger transaction needs at least two entries.', 422, undefined, {
      code: 'LEDGER_INVALID',
    });
  }
  let debits = 0n;
  let credits = 0n;
  for (const entry of entries) {
    if (typeof entry.amount !== 'bigint' || entry.amount <= 0n) {
      throw new AppError('Ledger amounts must be positive BigInt minor units.', 422, undefined, {
        code: 'LEDGER_INVALID',
      });
    }
    if (entry.direction === 'DEBIT') debits += entry.amount;
    else credits += entry.amount;
  }
  if (debits !== credits) {
    throw new AppError(`Unbalanced ledger transaction: debits ${debits} ≠ credits ${credits}.`, 422, undefined, {
      code: 'LEDGER_UNBALANCED',
    });
  }
}

/**
 * Post one balanced transaction. Pass an existing transaction client to
 * compose with a caller's transaction (the settlement path does); otherwise
 * one is opened here. Either way the transaction and all its entries land
 * together or not at all.
 */
export async function postTransaction(
  input: PostTransactionInput,
  tx?: Db,
): Promise<{ id: string }> {
  assertBalanced(input.entries);

  const run = async (db: Db) => {
    await ensureAccounts(db);
    const codes = [...new Set(input.entries.map((entry) => entry.accountCode))];
    const accounts = await db.ledgerAccount.findMany({
      where: { code: { in: codes } },
      select: { id: true, code: true },
    });
    const idByCode = new Map(accounts.map((account) => [account.code, account.id]));
    for (const code of codes) {
      if (!idByCode.has(code)) {
        // The chart above is ensured line by line, so this is a code that is
        // not in it — a programming error, said loudly rather than posted
        // against nothing.
        throw new AppError(`Unknown ledger account: ${code}`, 500);
      }
    }

    return db.ledgerTransaction.create({
      data: {
        memo: input.memo ?? null,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
        occurredAt: input.occurredAt,
        entries: {
          create: input.entries.map((entry) => ({
            accountId: idByCode.get(entry.accountCode)!,
            direction: entry.direction,
            amount: entry.amount,
          })),
        },
      },
      select: { id: true },
    });
  };

  return tx ? run(tx) : prisma.$transaction(run);
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  type: LedgerAccountType;
  debits: bigint;
  credits: bigint;
  /** Debits minus credits: positive means the account sits on the debit side. */
  balance: bigint;
}

/**
 * The proof the books keep: per-account sums, and total debits equal to
 * total credits. `balanced` false here is not a display bug — it means an
 * unbalanced transaction reached the tables some way other than this module.
 */
export async function trialBalance(db: Db = prisma): Promise<{
  accounts: TrialBalanceRow[];
  totalDebits: bigint;
  totalCredits: bigint;
  balanced: boolean;
}> {
  const [accounts, grouped] = await Promise.all([
    db.ledgerAccount.findMany({ orderBy: { code: 'asc' }, select: { id: true, code: true, name: true, type: true } }),
    db.ledgerEntry.groupBy({ by: ['accountId', 'direction'], _sum: { amount: true } }),
  ]);

  const sums = new Map<string, { debits: bigint; credits: bigint }>();
  for (const row of grouped) {
    const entry = sums.get(row.accountId) ?? { debits: 0n, credits: 0n };
    if (row.direction === 'DEBIT') entry.debits += row._sum.amount ?? 0n;
    else entry.credits += row._sum.amount ?? 0n;
    sums.set(row.accountId, entry);
  }

  let totalDebits = 0n;
  let totalCredits = 0n;
  const rows = accounts.map((account) => {
    const { debits, credits } = sums.get(account.id) ?? { debits: 0n, credits: 0n };
    totalDebits += debits;
    totalCredits += credits;
    return { code: account.code, name: account.name, type: account.type, debits, credits, balance: debits - credits };
  });

  return { accounts: rows, totalDebits, totalCredits, balanced: totalDebits === totalCredits };
}
