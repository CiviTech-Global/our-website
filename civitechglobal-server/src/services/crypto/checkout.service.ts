import { randomInt } from 'node:crypto';
import { Prisma, type CryptoTransfer } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../../middleware/errorHandler.js';
import { toPage } from '../../utils/page.js';
import { audit } from '../marketplace-ops.service.js';
import { notifyStaffSafely } from '../notifications.service.js';
import { cleanTxId } from './address.js';
import { incoming, type Incoming } from './chains.js';
import { COINS, COIN_KEYS, coinLabel, coinOf, formatUnits, toUnits, type Coin, type Network, type Wallets } from './coins.js';
import { rateOf, tomanRates } from './rates.js';
import { getCryptoSettings, hasWallet, readWallets } from './wallets.service.js';

/**
 * Paying in crypto, straight from the payer's wallet to the owner's.
 *
 * The site never holds a coin and never holds a key. It names an address and
 * an exact amount, watches the public chain, and recognises the transfer by
 * that amount. When a payment is shared, the payer makes one transfer for
 * each recipient: nothing here could divide a single one afterwards.
 *
 * A transfer that does not match (another amount, too late, twice) is never
 * guessed at. It goes to a person.
 */

const HOUR = 3_600_000;
const MINUTE = 60_000;

/** How long after its price an unpaid transfer is still looked for. */
const WATCH_HOURS = 48;
/** An attempt nobody paid is closed after this. */
export const ABANDON_HOURS = 72;

/** A partner's share, as PaymentIntent.splits carries it for crypto. */
export interface CryptoShare {
  wallets: Wallets;
  name: string | null;
  amount: bigint;
}

/**
 * What a partner is owed of a payment, less our commission.
 *
 * Unlike the card gateway, which pays us everything while no commission is
 * set, a transfer goes to whoever the money belongs to: at 0% that is all of
 * it to the partner. A partner who has added no wallet gets no transfer of
 * their own: the whole payment comes to us, and the books say what we owe.
 */
export function cryptoShare(total: bigint, percent: number, payee: { name: string; wallets: Wallets } | null): CryptoShare[] | undefined {
  if (!payee || !hasWallet(payee.wallets)) return undefined;
  return [{ wallets: payee.wallets, name: payee.name, amount: total - (total * BigInt(percent)) / 100n }];
}

export const sharesJson = (shares: CryptoShare[]) =>
  shares.map((share) => ({ ...share, amount: share.amount.toString() })) as unknown as Prisma.InputJsonValue;

// ---------------------------------------------------------------------------
// Who is to be paid
// ---------------------------------------------------------------------------

const INTENT_SELECT = {
  id: true,
  reference: true,
  status: true,
  amount: true,
  splits: true,
  buyerReturnUrl: true,
  order: { select: { code: true, status: true } },
  subscription: { select: { code: true, status: true } },
  paymentRequest: { select: { code: true, title: true, paidAt: true, cancelledAt: true, expiresAt: true } },
  cryptoTransfers: { orderBy: { createdAt: 'asc' } },
} as const satisfies Prisma.PaymentIntentSelect;

type Intent = Prisma.PaymentIntentGetPayload<{ select: typeof INTENT_SELECT }>;

interface Payee {
  recipient: 'PLATFORM' | 'PARTNER';
  name: string | null;
  amount: bigint;
  wallets: Wallets;
}

type Shared = Pick<Intent, 'amount' | 'splits'>;

/** The recipients and their amounts, fixed when the payment was started. */
function sharesOf(intent: Shared): Array<Omit<Payee, 'wallets'> & { wallets: Wallets | null }> {
  const split = (Array.isArray(intent.splits) ? intent.splits[0] : null) as { wallets?: unknown; name?: string | null; amount: string } | null;
  const partner = split ? BigInt(split.amount) : 0n;
  return [
    ...(partner > 0n
      ? [{ recipient: 'PARTNER' as const, name: split!.name ?? null, amount: partner, wallets: readWallets(split!.wallets) }]
      : []),
    ...(intent.amount > partner ? [{ recipient: 'PLATFORM' as const, name: null, amount: intent.amount - partner, wallets: null }] : []),
  ];
}

async function payeesOf(intent: Shared): Promise<Payee[]> {
  const { wallets } = await getCryptoSettings();
  return sharesOf(intent).map((share) => ({ ...share, wallets: share.wallets ?? wallets }));
}

/** Settled, or waiting for a person: not to be asked for again. */
const isTaken = (transfer: CryptoTransfer) => transfer.status === 'CONFIRMED' || transfer.status === 'REVIEW';

function isPaidInFull(intent: Shared, transfers: Array<Pick<CryptoTransfer, 'recipient' | 'status'>>): boolean {
  return sharesOf(intent).every(({ recipient }) => transfers.some((row) => row.recipient === recipient && row.status === 'CONFIRMED'));
}

async function intentOf(reference: string): Promise<Intent> {
  const intent = await prisma.paymentIntent.findFirst({ where: { reference, driver: 'crypto' }, select: INTENT_SELECT });
  if (!intent) throw new AppError('این پرداخت پیدا نشد.', 404);
  return intent;
}

/** Whether what it pays for still wants paying. */
function isPayable(intent: Intent): boolean {
  if (intent.status !== 'PENDING' && intent.status !== 'CREATED') return false;
  if (intent.order) return intent.order.status === 'PENDING' || intent.order.status === 'AWAITING_PAYMENT';
  if (intent.subscription) return intent.subscription.status === 'PENDING_PAYMENT';
  const bill = intent.paymentRequest;
  return Boolean(bill && !bill.paidAt && !bill.cancelledAt && (!bill.expiresAt || bill.expiresAt > new Date()));
}

/** The coins everybody still to be paid can receive, at a price we trust. */
function coinsFor(payees: Payee[], rates: Partial<Record<Coin, bigint>>) {
  return COIN_KEYS.flatMap((coin) => {
    const rate = rates[coin];
    const { network, minimum } = COINS[coin];
    if (!rate || payees.length === 0 || !payees.every((payee) => payee.wallets[network])) return [];
    if (payees.some((payee) => toUnits(payee.amount, rate, coin) < minimum)) return [];
    const total = payees.reduce((sum, payee) => sum + toUnits(payee.amount, rate, coin), 0n);
    return [{ coin, network, about: formatUnits(total, coin) }];
  });
}

const unpaid = (payees: Payee[], transfers: CryptoTransfer[]) =>
  payees.filter((payee) => !transfers.some((row) => row.recipient === payee.recipient && isTaken(row)));

// ---------------------------------------------------------------------------
// The payer's page
// ---------------------------------------------------------------------------

export async function viewCheckout(reference: string) {
  const intent = await intentOf(reference);
  const payees = await payeesOf(intent);
  const payable = isPayable(intent);
  const left = unpaid(payees, intent.cryptoTransfers);
  const shown = payees.flatMap((payee) => {
    const own = intent.cryptoTransfers.filter((row) => row.recipient === payee.recipient);
    const row = own.find((r) => r.status === 'CONFIRMED') ?? own.find((r) => r.status === 'REVIEW') ?? own.filter((r) => r.status === 'WAITING').at(-1);
    return row ? [row] : [];
  });
  const settled = intent.status === 'SUCCEEDED';
  const back = intent.buyerReturnUrl;
  return {
    reference,
    state: settled ? ('PAID' as const) : payable || shown.some(isTaken) ? ('OPEN' as const) : ('CLOSED' as const),
    title: intent.paymentRequest?.title ?? intent.order?.code ?? intent.subscription?.code ?? '',
    amount: intent.amount.toString(),
    recipients: payees.length,
    /** Where to go when it is done; it runs its usual confirmation there. */
    returnUrl: back ? `${back}${back.includes('?') ? '&' : '?'}reference=${encodeURIComponent(reference)}` : null,
    coins: payable && left.length > 0 ? coinsFor(left, await tomanRates()) : [],
    transfers: shown.map((row) => {
      const coin = coinOf(row.coin);
      return {
        id: row.id,
        recipient: row.recipient,
        recipientName: row.recipientName,
        coin,
        network: row.network as Network,
        address: row.address,
        amount: formatUnits(BigInt(row.amountUnits), coin),
        amountIrt: row.amountIrt.toString(),
        status: row.status,
        expiresAt: row.expiresAt,
        claimedTxId: row.claimedTxId,
        txId: row.txId,
      };
    }),
  };
}

const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * Name an address and an exact amount for everybody not yet paid.
 *
 * Asking again for the same coin while its price holds changes nothing, so a
 * reload cannot swap the amount under somebody who is typing it.
 */
export async function quote(reference: string, coin: Coin): Promise<void> {
  const intent = await intentOf(reference);
  if (!isPayable(intent)) throw new AppError('این پرداخت دیگر باز نیست.', 409);
  const { enabled } = await getCryptoSettings();
  if (!enabled) throw new AppError('پرداخت با رمزارز اکنون فعال نیست.', 409);

  const { network, minutes, tailMax, tailUnit } = COINS[coin];
  const payees = await payeesOf(intent);
  const rate = await rateOf(coin);

  await prisma.$transaction(async (tx) => {
    // One quote at a time for one payment, or two tabs would leave two live
    // amounts for the same share.
    await tx.$queryRaw`SELECT id FROM payment_intents WHERE id = ${intent.id} FOR UPDATE`;
    const transfers = await tx.cryptoTransfer.findMany({ where: { intentId: intent.id } });
    for (const payee of unpaid(payees, transfers)) {
      const live = transfers.find((row) => row.recipient === payee.recipient && row.status === 'WAITING');
      if (live && live.coin === coin && live.expiresAt > new Date()) continue;
      if (live) await tx.cryptoTransfer.update({ where: { id: live.id }, data: { status: 'REPLACED' } });

      const address = payee.wallets[network];
      if (!address) throw new AppError('گیرنده برای این ارز کیف پول ندارد. ارز دیگری انتخاب کنید.', 409);
      const base = toUnits(payee.amount, rate, coin);
      let created = false;
      for (let attempt = 0; attempt < 20 && !created; attempt++) {
        const amountUnits = (base + BigInt(randomInt(1, tailMax + 1)) * tailUnit).toString();
        // skipDuplicates: a taken amount must not end the transaction.
        const { count } = await tx.cryptoTransfer.createMany({
          data: [
            {
              intentId: intent.id,
              recipient: payee.recipient,
              recipientName: payee.name,
              coin,
              network,
              address,
              amountUnits,
              amountIrt: payee.amount,
              rateIrt: rate,
              expiresAt: new Date(Date.now() + minutes * MINUTE),
            },
          ],
          skipDuplicates: true,
        });
        created = count === 1;
      }
      if (!created) throw new AppError('ساخت مبلغ یکتا ممکن نشد. دوباره تلاش کنید.', 503);
    }
  });
}

/** The payer says which transaction was theirs. Only where to look. */
export async function claim(reference: string, transferId: string, value: string): Promise<void> {
  const intent = await intentOf(reference);
  const transfer = intent.cryptoTransfers.find((row) => row.id === transferId);
  if (!transfer || transfer.status !== 'WAITING') throw new AppError('این انتقال دیگر در انتظار نیست.', 409);
  const txId = cleanTxId(transfer.network as Network, value);
  if (!txId) throw new AppError('شناسهٔ تراکنش معتبر نیست.', 400);
  const used = await prisma.cryptoTransfer.count({ where: { network: transfer.network, address: transfer.address, txId } });
  if (used > 0) throw new AppError('این تراکنش پیش‌تر برای پرداخت دیگری ثبت شده است.', 409);
  await prisma.cryptoTransfer.update({ where: { id: transfer.id }, data: { claimedTxId: txId } });
}

// ---------------------------------------------------------------------------
// Watching the chain
// ---------------------------------------------------------------------------

/** Record one arrival against the transfer it answers. */
async function receive(transfer: CryptoTransfer, tx: Incoming, exact: boolean): Promise<void> {
  const coin = coinOf(transfer.coin);
  const deadline = transfer.expiresAt.getTime() + COINS[coin].graceMinutes * MINUTE;
  try {
    const status = await prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM payment_intents WHERE id = ${transfer.intentId} FOR UPDATE`;
      const siblings = { intentId: transfer.intentId, recipient: transfer.recipient, id: { not: transfer.id } };
      const paid = await db.cryptoTransfer.count({ where: { ...siblings, status: 'CONFIRMED' } });
      const next = exact && tx.at.getTime() <= deadline && paid === 0 ? 'CONFIRMED' : 'REVIEW';
      const { count } = await db.cryptoTransfer.updateMany({
        where: { id: transfer.id, status: { in: ['WAITING', 'REPLACED'] } },
        data: { status: next, txId: tx.txId, receivedUnits: tx.units.toString(), receivedAt: tx.at },
      });
      if (count === 0) return null;
      // Whatever else was being asked for this share is no longer needed.
      if (next === 'CONFIRMED') await db.cryptoTransfer.updateMany({ where: { ...siblings, status: 'WAITING' }, data: { status: 'REPLACED' } });
      return next;
    });
    if (status === 'REVIEW') {
      notifyStaffSafely('billing', {
        type: 'crypto.review',
        title: 'یک پرداخت رمزارزی به بررسی نیاز دارد',
        body: `${formatUnits(tx.units, coin)} ${coinLabel(coin)}`,
        link: '/admin/crypto',
      });
    }
  } catch (error) {
    // The same transaction already answers another transfer.
    if (!isDuplicate(error)) throw error;
  }
}

/** Look for these transfers on their chains, one question per address. */
async function look(transfers: CryptoTransfer[]): Promise<void> {
  const groups = new Map<string, CryptoTransfer[]>();
  for (const row of transfers) {
    const key = `${row.coin} ${row.address}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  for (const rows of groups.values()) {
    const coin = coinOf(rows[0].coin);
    const { address, network } = rows[0];
    // An hour early: a block's own clock may run behind ours.
    const since = new Date(Math.min(...rows.map((row) => row.createdAt.getTime())) - HOUR);
    let arrived: Incoming[];
    try {
      arrived = await incoming(coin, address, since, rows.flatMap((row) => row.claimedTxId ?? []));
    } catch (error) {
      logger.warn({ err: error, coin }, 'Could not read the chain; it is asked again on the next round');
      continue;
    }
    if (arrived.length === 0) continue;

    const [known, exact] = await Promise.all([
      prisma.cryptoTransfer.findMany({ where: { network, address, txId: { in: arrived.map((tx) => tx.txId) } }, select: { txId: true } }),
      prisma.cryptoTransfer.findMany({ where: { coin, address, amountUnits: { in: arrived.map((tx) => tx.units.toString()) } } }),
    ]);
    const done = new Set(known.map((row) => row.txId));
    for (const tx of arrived) {
      if (done.has(tx.txId)) continue;
      // The amount decides whose it is. Only when it is nobody's does a
      // payer's claim count, and then a person looks at it: otherwise anyone
      // reading the public chain could claim a stranger's payment.
      const owner = exact.find((row) => row.amountUnits === tx.units.toString());
      const claimant = owner ? undefined : rows.find((row) => row.claimedTxId === tx.txId && row.status === 'WAITING');
      if (owner) await receive(owner, tx, true);
      else if (claimant) await receive(claimant, tx, false);
    }
  }
}

const lastLook = new Map<string, number>();
const LOOK_EVERY_MS = 10_000;

/** What the payment driver asks: is this one paid? */
export async function checkPayment(reference: string): Promise<'SUCCEEDED' | 'PENDING'> {
  const intent = await intentOf(reference);
  if (intent.status === 'SUCCEEDED') return 'SUCCEEDED';
  const now = Date.now();
  const open = intent.cryptoTransfers.filter((row) => row.status === 'WAITING' || row.status === 'REPLACED');
  if (open.length > 0 && now - (lastLook.get(intent.id) ?? 0) > LOOK_EVERY_MS) {
    if (lastLook.size > 5_000) lastLook.clear();
    lastLook.set(intent.id, now);
    await look(open);
  }
  const transfers = await prisma.cryptoTransfer.findMany({ where: { intentId: intent.id } });
  return isPaidInFull(intent, transfers) ? 'SUCCEEDED' : 'PENDING';
}

/**
 * The background round: a payer who closed the page has still paid.
 * Returns the payments that are now complete, for the caller to confirm.
 */
export async function sweepTransfers(): Promise<string[]> {
  const open = await prisma.cryptoTransfer.findMany({
    where: { status: { in: ['WAITING', 'REPLACED'] }, createdAt: { gt: new Date(Date.now() - WATCH_HOURS * HOUR) } },
  });
  if (open.length > 0) await look(open);

  // Nobody paid, and nothing is waiting for a decision.
  await prisma.paymentIntent.updateMany({
    where: {
      driver: 'crypto',
      status: { in: ['CREATED', 'PENDING'] },
      createdAt: { lt: new Date(Date.now() - ABANDON_HOURS * HOUR) },
      cryptoTransfers: { none: { status: { in: ['CONFIRMED', 'REVIEW'] } } },
    },
    data: { status: 'FAILED', failureReason: 'no transfer arrived' },
  });

  const waiting = await prisma.paymentIntent.findMany({
    where: { driver: 'crypto', status: { not: 'SUCCEEDED' }, reference: { not: null }, cryptoTransfers: { some: { status: 'CONFIRMED' } } },
    select: { reference: true, amount: true, splits: true, cryptoTransfers: { select: { recipient: true, status: true } } },
  });
  return waiting.filter((row) => isPaidInFull(row, row.cryptoTransfers)).map((row) => row.reference!);
}

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

/** Something arrived that needs a decision, or a payer's claim nobody could find. */
const attention = (): Prisma.CryptoTransferWhereInput => ({
  OR: [{ status: 'REVIEW' }, { status: { in: ['WAITING', 'REPLACED'] }, claimedTxId: { not: null }, expiresAt: { lt: new Date() } }],
});

export async function listTransfers(query: { page: number; pageSize: number; show: 'attention' | 'received' | 'all' }) {
  const where = query.show === 'attention' ? attention() : query.show === 'received' ? { status: 'CONFIRMED' as const } : {};
  const [rows, total] = await Promise.all([
    prisma.cryptoTransfer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
      include: {
        intent: {
          select: {
            status: true,
            order: { select: { code: true } },
            subscription: { select: { code: true } },
            paymentRequest: { select: { code: true, title: true } },
          },
        },
      },
    }),
    prisma.cryptoTransfer.count({ where }),
  ]);
  return toPage(
    rows.map(({ intent, amountUnits, receivedUnits, amountIrt, rateIrt, ...row }) => {
      const coin = coinOf(row.coin);
      return {
        ...row,
        amount: formatUnits(BigInt(amountUnits), coin),
        received: receivedUnits ? formatUnits(BigInt(receivedUnits), coin) : null,
        amountIrt: amountIrt.toString(),
        rateIrt: rateIrt.toString(),
        code: intent.paymentRequest?.code ?? intent.order?.code ?? intent.subscription?.code ?? null,
        title: intent.paymentRequest?.title ?? null,
        paid: intent.status === 'SUCCEEDED',
        /** The same rule as attention(), for one row. */
        needsDecision:
          row.status === 'REVIEW' ||
          ((row.status === 'WAITING' || row.status === 'REPLACED') && row.claimedTxId !== null && row.expiresAt < new Date()),
      };
    }),
    total,
    query.page,
    query.pageSize,
  );
}

/** Decide on what arrived. Returns the payment to confirm when it was accepted. */
export async function reviewTransfer(actorId: string, id: string, accept: boolean): Promise<string | null> {
  const transfer = await prisma.cryptoTransfer.findFirst({
    where: { AND: [{ id }, attention()] },
    include: { intent: { select: { reference: true } } },
  });
  if (!transfer) throw new AppError('این انتقال در انتظار بررسی نیست.', 409);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.cryptoTransfer.updateMany({
      where: { id, status: transfer.status },
      data: { status: accept ? 'CONFIRMED' : 'REJECTED', reviewedById: actorId, reviewedAt: new Date() },
    });
    if (count === 0) throw new AppError('این انتقال در انتظار بررسی نیست.', 409);
    if (accept) {
      await tx.cryptoTransfer.updateMany({
        where: { intentId: transfer.intentId, recipient: transfer.recipient, id: { not: id }, status: 'WAITING' },
        data: { status: 'REPLACED' },
      });
    }
  });
  await audit(actorId, {
    action: accept ? 'crypto.accepted' : 'crypto.rejected',
    targetType: 'payment',
    targetId: id,
    meta: { coin: transfer.coin, txId: transfer.txId ?? transfer.claimedTxId, amountIrt: transfer.amountIrt.toString() },
  });
  return accept ? transfer.intent.reference : null;
}
