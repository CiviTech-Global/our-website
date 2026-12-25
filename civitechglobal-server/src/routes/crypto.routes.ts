import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../auth/permissions.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { cryptoRateLimiter, payoutRateLimiter } from '../middleware/rateLimit.js';
import { requirePermission } from '../middleware/requirePermission.js';
import * as checkout from '../services/crypto/checkout.service.js';
import { COIN_KEYS } from '../services/crypto/coins.js';
import { tomanRates } from '../services/crypto/rates.js';
import { canPayInCrypto } from '../services/crypto/visitor.js';
import * as wallets from '../services/crypto/wallets.service.js';
import { confirmByReference } from '../services/payment/confirmation.service.js';
import { partnerCommissionPercent } from '../services/payment/partner-split.js';
import { successResponse } from '../utils/apiResponse.js';
import { sheba } from '../validators/payments.schema.js';

/**
 * Paying in crypto, and who is paid where.
 *
 * The payer's page (/checkout/:reference) is public: the reference is random
 * and is the credential, as a bill's code is. The page can choose a coin and
 * say which transaction was theirs, and neither can mark anything paid.
 */

const router = Router();

const wrap =
  (handler: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

const referenceOf = (req: Request) => z.string().regex(/^cr_[0-9a-f]{48}$/, 'شناسهٔ پرداخت معتبر نیست').parse(req.params.reference);
const password = z.string().min(1, 'رمز عبور لازم است').max(200);

/** Whether this visitor is offered crypto. Asked before showing the button. */
router.get(
  '/offer',
  wrap(async (req, res) => {
    successResponse(res, { offered: await canPayInCrypto(req) });
  }),
);

// ---------------------------------------------------------------------------
// The payer's page
// ---------------------------------------------------------------------------

router.get(
  '/checkout/:reference',
  wrap(async (req, res) => {
    const reference = referenceOf(req);
    const before = await checkout.viewCheckout(reference);
    // Asking is also what looks at the chain; the driver spaces the questions.
    if (before.state !== 'PAID' && before.transfers.length > 0) {
      await confirmByReference(reference);
      successResponse(res, await checkout.viewCheckout(reference));
      return;
    }
    successResponse(res, before);
  }),
);

router.post(
  '/checkout/:reference/quote',
  cryptoRateLimiter,
  wrap(async (req, res) => {
    const reference = referenceOf(req);
    const { coin } = z.object({ coin: z.enum(COIN_KEYS) }).parse(req.body);
    await checkout.quote(reference, coin);
    successResponse(res, await checkout.viewCheckout(reference));
  }),
);

router.post(
  '/checkout/:reference/transaction',
  cryptoRateLimiter,
  wrap(async (req, res) => {
    const reference = referenceOf(req);
    const body = z.object({ transferId: z.string().min(1).max(40), txId: z.string().trim().min(20).max(120) }).parse(req.body);
    await checkout.claim(reference, body.transferId, body.txId);
    await confirmByReference(reference);
    successResponse(res, await checkout.viewCheckout(reference));
  }),
);

// ---------------------------------------------------------------------------
// Where a member is paid
// ---------------------------------------------------------------------------

router.get(
  '/payees/mine',
  authenticate,
  wrap(async (req, res) => {
    successResponse(res, await wallets.listOwnPayees(req.user!.userId));
  }),
);

router.put(
  '/payees/mine/:kind/:id',
  payoutRateLimiter,
  authenticate,
  wrap(async (req, res) => {
    const { kind, id } = z.object({ kind: z.enum(wallets.PAYEE_KINDS), id: z.string().min(1).max(40) }).parse(req.params);
    const body = z
      .object({ iban: z.union([z.literal('').transform(() => null), z.null(), sheba]), wallets: wallets.walletsSchema, password })
      .parse(req.body);
    await wallets.saveOwnPayee(req.user!.userId, kind, id, body);
    successResponse(res, await wallets.listOwnPayees(req.user!.userId), 'ذخیره شد.');
  }),
);

// ---------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------

const desk = [authenticate, requirePermission(PERMISSIONS.billing)] as const;

router.get(
  '/admin/payees',
  ...desk,
  wrap(async (req, res) => {
    const { search } = z.object({ search: z.string().trim().min(2).max(80) }).parse(req.query);
    successResponse(res, await wallets.searchPayees(search));
  }),
);

router.get(
  '/admin/settings',
  ...desk,
  wrap(async (_req, res) => {
    const [settings, rates] = await Promise.all([wallets.getCryptoSettings(), tomanRates()]);
    successResponse(res, {
      ...settings,
      commissionPercent: partnerCommissionPercent(),
      rates: Object.fromEntries(Object.entries(rates).map(([coin, rate]) => [coin, rate.toString()])),
    });
  }),
);

router.put(
  '/admin/settings',
  payoutRateLimiter,
  authenticate,
  authorize('SUPER_ADMIN'),
  wrap(async (req, res) => {
    const { password: given, ...settings } = z.object({ enabled: z.boolean(), wallets: wallets.walletsSchema, password }).parse(req.body);
    successResponse(res, await wallets.saveCryptoSettings(req.user!.userId, settings, given), 'ذخیره شد.');
  }),
);

router.get(
  '/admin/transfers',
  ...desk,
  wrap(async (req, res) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(20),
        show: z.enum(['attention', 'received', 'all']).default('attention'),
      })
      .parse(req.query);
    successResponse(res, await checkout.listTransfers(query));
  }),
);

router.post(
  '/admin/transfers/:id/review',
  ...desk,
  wrap(async (req, res) => {
    const id = z.string().min(1).max(40).parse(req.params.id);
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const reference = await checkout.reviewTransfer(req.user!.userId, id, accept);
    if (reference) await confirmByReference(reference);
    successResponse(res, null, 'ثبت شد.');
  }),
);

export default router;
