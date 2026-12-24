import type { RevenueStream } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { ACCOUNT_CODES, postTransaction, type AccountCode, type PostingEntry } from '../ledger/ledger.service.js';
import { recordRevenue } from '../revenue/revenue.service.js';
import { partnerCommissionPercent } from './partner-split.js';

/**
 * Turning a settled payment into books.
 *
 * Once a PaymentIntent is SUCCEEDED, two records must exist for it: a
 * balanced ledger transaction (debit the gateway-clearing asset, credit the
 * revenue account the purpose maps to) and a RevenueEntry for the reports.
 * See business-systems/07-payments-and-ledger.md §3.2–3.4.
 *
 * Idempotent by construction rather than by caller discipline: the confirm
 * paths (gateway callback, return page, a refreshed tab, a late webhook) all
 * funnel here, so this locks the intent row and checks for an existing
 * posting inside one transaction. The first caller posts; everyone after —
 * however concurrent — finds the fact and does nothing. A confirm that runs
 * while the intent is not yet SUCCEEDED posts nothing, and the next one
 * retries, so a posting failure never strands the books: any later confirm
 * heals them.
 */

/** Which revenue line a settled intent belongs to, by purpose. */
const REVENUE_ACCOUNT: Record<RevenueStream, AccountCode> = {
  BUSINESS_PLAN: ACCOUNT_CODES.revenueBusinessPlan,
  USER_PLAN: ACCOUNT_CODES.revenueUserPlan,
  MARKETPLACE_COMMISSION: ACCOUNT_CODES.revenueMarketplaceCommission,
  CONSULTATION_COMMISSION: ACCOUNT_CODES.revenueConsultationCommission,
  FREELANCE_FEE: ACCOUNT_CODES.revenueFreelanceFee,
  BOOST: ACCOUNT_CODES.revenueBoost,
  INSURANCE_COMMISSION: ACCOUNT_CODES.revenueInsuranceCommission,
  SOFTWARE: ACCOUNT_CODES.revenueSoftware,
  TRAINING: ACCOUNT_CODES.revenueTraining,
};

const INTENT_SELECT = {
  id: true,
  purpose: true,
  driver: true,
  status: true,
  amount: true,
  payerUserId: true,
  settledAt: true,
  splits: true,
  subscription: { select: { code: true, subject: true, userId: true } },
  order: { select: { code: true } },
  paymentRequest: {
    select: { code: true, title: true, revenueStream: true, consultationRequestId: true, awardId: true, payee: true },
  },
} as const;

type SettledIntent = NonNullable<Awaited<ReturnType<typeof prisma.paymentIntent.findFirst<{ select: typeof INTENT_SELECT }>>>>;

/** The stream the intent's purpose books to; null means "no posting for this". */
function streamFor(intent: SettledIntent): RevenueStream | null {
  if (intent.purpose === 'SUBSCRIPTION') {
    // COMPANY holders are businesses too; RevenueEntry has no company link,
    // so the payer stays the person on the row.
    return intent.subscription?.subject === 'USER' ? 'USER_PLAN' : 'BUSINESS_PLAN';
  }
  if (intent.purpose === 'ORDER') {
    return 'MARKETPLACE_COMMISSION';
  }
  if (intent.purpose === 'PAYMENT_REQUEST') {
    const request = intent.paymentRequest;
    if (!request) return null;
    // Staff may name the stream at issue; otherwise the links say it.
    if (request.revenueStream) return request.revenueStream;
    if (request.consultationRequestId) return 'CONSULTATION_COMMISSION';
    if (request.awardId) return 'FREELANCE_FEE';
    return 'SOFTWARE';
  }
  return null;
}

/**
 * An order's money, divided: our commission is revenue, the rest is the
 * seller's.
 *
 * Booking the whole amount as commission reported every sale in every shop as
 * the platform's own income. When the gateway already sent the seller's share
 * to their bank (`splits`), only the remainder ever reaches us; otherwise all
 * of it does, and the seller's part is owed to them until it is paid out.
 */
export function orderShares(amount: bigint, splits: unknown, percent: number) {
  const sent = Array.isArray(splits)
    ? splits.reduce<bigint>((sum, split) => sum + BigInt((split as { amount: string }).amount), 0n)
    : 0n;
  if (sent > 0n) return { received: amount - sent, commission: amount - sent, payable: 0n };
  const commission = (amount * BigInt(percent)) / 100n;
  return { received: amount, commission, payable: amount - commission };
}

function memoFor(intent: SettledIntent): string {
  if (intent.purpose === 'SUBSCRIPTION') return `اشتراک ${intent.subscription?.code ?? ''}`.trim();
  if (intent.purpose === 'ORDER') return `سفارش ${intent.order?.code ?? ''}`.trim();
  return `صورتحساب ${intent.paymentRequest?.code ?? ''}`.trim();
}

/**
 * Post the books for a settled intent, once. Safe to call on every confirm —
 * a no-op until the intent is SUCCEEDED, and a no-op after the first posting.
 */
export async function postSettlementForReference(reference: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Serialise concurrent confirms on the intent row itself, so the
    // check-then-post below cannot run twice at once. A raw lock rather than
    // a unique index because the ledger's reference columns are deliberately
    // generic strings, shared by every module that posts.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM payment_intents WHERE "reference" = ${reference} FOR UPDATE
    `;
    if (locked.length === 0) return;

    const intent = await tx.paymentIntent.findFirst({ where: { reference }, select: INTENT_SELECT });
    if (!intent || intent.status !== 'SUCCEEDED') return;

    const posted = await tx.ledgerTransaction.findFirst({
      where: { referenceType: 'payment_intent', referenceId: intent.id },
      select: { id: true },
    });
    if (posted) return;

    const stream = streamFor(intent);
    if (!stream) return;

    const occurredAt = intent.settledAt ?? new Date();
    const { received, commission, payable } =
      // A bill with somebody's share in it is not all ours either.
      intent.purpose === 'ORDER' || intent.paymentRequest?.payee || Array.isArray(intent.splits)
        ? orderShares(intent.amount, intent.splits, partnerCommissionPercent())
        : { received: intent.amount, commission: intent.amount, payable: 0n };

    const entries: PostingEntry[] = [
      { accountCode: intent.driver === 'crypto' ? ACCOUNT_CODES.cryptoWallets : ACCOUNT_CODES.gatewayClearing, direction: 'DEBIT', amount: received },
      { accountCode: REVENUE_ACCOUNT[stream], direction: 'CREDIT', amount: commission },
      { accountCode: ACCOUNT_CODES.partnerPayable, direction: 'CREDIT', amount: payable },
    ];
    // All of it went to a partner's own wallet: nothing passed through our books.
    if (received === 0n) return;

    await postTransaction(
      {
        memo: memoFor(intent),
        referenceType: 'payment_intent',
        referenceId: intent.id,
        occurredAt,
        // The ledger takes no zero lines: with no commission there is no revenue.
        entries: entries.filter((entry) => entry.amount > 0n),
      },
      tx,
    );

    if (commission === 0n) return;
    await recordRevenue(
      {
        stream,
        amount: commission,
        userId: intent.purpose === 'SUBSCRIPTION' ? (intent.subscription?.userId ?? intent.payerUserId ?? undefined) : (intent.payerUserId ?? undefined),
        source: `payment:${reference}`,
        description: memoFor(intent),
        occurredAt,
      },
      tx,
    );
  });
}
