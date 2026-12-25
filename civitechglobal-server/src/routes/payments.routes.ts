import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { PERMISSIONS } from '../auth/permissions.js';
import { authenticate, optionalAuth } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { paymentUploadRateLimiter } from '../middleware/rateLimit.js';
import { AppError } from '../middleware/errorHandler.js';
import { successResponse } from '../utils/apiResponse.js';
import { MAX_FILE_BYTES, MAX_FILES } from '../services/attachment.service.js';
import { serveStoredFile } from '../services/file-response.js';
import { allowedMethod } from '../services/crypto/visitor.js';
import { paymentConfig } from '../services/payment/index.js';
import { forClient, hopPage } from '../services/payment/gateway-hop.js';
import { zibalCallbackTarget } from '../services/payment/confirmation.service.js';
import * as paymentRequests from '../services/payment/payment-request.service.js';
import {
  paymentRequestCodeSchema,
  paymentRequestConfirmSchema,
  paymentRequestCreateSchema,
  paymentRequestListSchema,
  paymentRequestUpdateSchema,
  payRequestSchema,
  paymentTransactionsListSchema,
} from '../validators/payments.schema.js';
import { listTransactions } from '../services/payment/transactions.service.js';

/**
 * Payments.
 *
 * GET /zibal/callback is the gateway's way back in: unauthenticated by design
 * — the buyer arrives from the gateway's redirect, possibly with no session —
 * and the query string is treated as untrusted throughout (see
 * confirmation.service.ts).
 *
 * /requests* is the staff-issued bill for arranged work (a consultation, a
 * freelance contract): create and list need the billing permission; the
 * status, pay and confirm endpoints are code-gated and public, like the
 * public intake forms — the code is the credential, and there may be no
 * account on the other end at all.
 */

const router = Router();

/** Buffered, never written by multer: attachment.service inspects the bytes first. */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES, fields: 4, fieldSize: 64 * 1024 },
}).array('files', MAX_FILES);

const filesOf = (req: Request) =>
  ((req.files as Express.Multer.File[] | undefined) ?? []).map((file) => ({
    originalName: file.originalname,
    buffer: file.buffer,
  }));

/** JSON, or the `payload` field of a form that also carries files. */
function bodyOf(req: Request): unknown {
  if (typeof req.body?.payload !== 'string') return req.body;
  try {
    return JSON.parse(req.body.payload);
  } catch {
    throw new AppError('قالب اطلاعات فرم نامعتبر است.', 400);
  }
}

const idOf = (req: Request, name = 'id') => z.string().min(1).max(40).parse(req.params[name]);

const wrap =
  (handler: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

const callbackQuerySchema = z.object({
  trackId: z.string().trim().min(1).max(40),
  success: z.string().max(4).optional(),
  status: z.string().max(8).optional(),
  orderId: z.string().max(60).optional(),
});

router.get('/zibal/callback', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = callbackQuerySchema.parse(req.query);
    res.redirect(await zibalCallbackTarget({ trackId: query.trackId, success: query.success }));
  } catch (error) {
    next(error);
  }
});

/** On the way to the gateway, for the app: see gateway-hop.ts. */
router.get('/zibal/start/:trackId', (req: Request, res: Response, next: NextFunction) => {
  const trackId = z.string().regex(/^[1-9]\d{0,18}$/).safeParse(req.params.trackId);
  if (!trackId.success) return next(new AppError('این پرداخت پیدا نشد.', 404));
  res.set('Referrer-Policy', 'strict-origin-when-cross-origin').type('html').send(hopPage(trackId.data));
});

router.post(
  '/requests',
  authenticate,
  requirePermission(PERMISSIONS.billing),
  upload,
  wrap(async (req, res) => {
    const body = paymentRequestCreateSchema.parse(bodyOf(req));
    successResponse(
      res,
      await paymentRequests.createPaymentRequest(req.user!.userId, body, filesOf(req)),
      'صورتحساب صادر شد.',
    );
  }),
);

// One link, for the desk. Under /admin because /requests/:code is the payer's.
const desk = [authenticate, requirePermission(PERMISSIONS.billing)] as const;

router.get(
  '/admin/requests/:id',
  ...desk,
  wrap(async (req, res) => {
    successResponse(res, await paymentRequests.getPaymentRequest(idOf(req)));
  }),
);

router.patch(
  '/admin/requests/:id',
  ...desk,
  wrap(async (req, res) => {
    const body = paymentRequestUpdateSchema.parse(req.body);
    successResponse(res, await paymentRequests.updatePaymentRequest(req.user!.userId, idOf(req), body), 'ذخیره شد.');
  }),
);

router.post(
  '/admin/requests/:id/files',
  ...desk,
  upload,
  wrap(async (req, res) => {
    successResponse(res, await paymentRequests.addStaffFiles(req.user!.userId, idOf(req), filesOf(req)), 'فایل افزوده شد.', 201);
  }),
);

router.get(
  '/admin/requests/:id/files/:fileId',
  ...desk,
  wrap(async (req, res) => {
    const file = await paymentRequests.openRequestFile(idOf(req), idOf(req, 'fileId'));
    serveStoredFile(res, file.object, file);
  }),
);

router.delete(
  '/admin/requests/:id/files/:fileId',
  ...desk,
  wrap(async (req, res) => {
    successResponse(res, await paymentRequests.removeRequestFile(req.user!.userId, idOf(req), idOf(req, 'fileId')), 'فایل حذف شد.');
  }),
);

router.get(
  '/requests',
  authenticate,
  requirePermission(PERMISSIONS.billing),
  wrap(async (req, res) => {
    const query = paymentRequestListSchema.parse(req.query);
    successResponse(res, await paymentRequests.listPaymentRequests(query));
  }),
);

router.get(
  '/requests/:code',
  optionalAuth,
  wrap(async (req, res) => {
    const code = paymentRequestCodeSchema.parse(req.params.code);
    const page = await paymentRequests.paymentRequestStatus(code);
    // Staff looking at their own link is not the customer opening it.
    if (!req.user || req.user.role === 'USER') await paymentRequests.markOpened(code);
    successResponse(res, page);
  }),
);

router.post(
  '/requests/:code/files',
  paymentUploadRateLimiter,
  upload,
  wrap(async (req, res) => {
    const code = paymentRequestCodeSchema.parse(req.params.code);
    successResponse(res, await paymentRequests.addCustomerFiles(code, filesOf(req)), 'فایل فرستاده شد.', 201);
  }),
);

router.get(
  '/requests/:code/files/:fileId',
  wrap(async (req, res) => {
    const code = paymentRequestCodeSchema.parse(req.params.code);
    const file = await paymentRequests.openPublicFile(code, idOf(req, 'fileId'));
    serveStoredFile(res, file.object, file);
  }),
);

router.post(
  '/requests/:code/pay',
  wrap(async (req, res) => {
    const code = paymentRequestCodeSchema.parse(req.params.code);
    const { locale, method } = payRequestSchema.parse(req.body ?? {});
    successResponse(res, forClient(req, await paymentRequests.startPayment(code, locale, await allowedMethod(req, method))));
  }),
);

router.post(
  '/requests/confirm',
  wrap(async (req, res) => {
    const body = paymentRequestConfirmSchema.parse(req.body);
    successResponse(res, await paymentRequests.confirmPayment(body.reference));
  }),
);

router.get(
  '/config',
  authenticate,
  requirePermission(PERMISSIONS.billing),
  wrap(async (_req, res) => {
    // Metadata only — see paymentConfig for why the merchant id never leaves
    // the server.
    successResponse(res, paymentConfig());
  }),
);

router.get(
  '/transactions',
  authenticate,
  requirePermission(PERMISSIONS.billing),
  wrap(async (req, res) => {
    const query = paymentTransactionsListSchema.parse(req.query);
    successResponse(res, await listTransactions(query));
  }),
);

export default router;
