import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { PERMISSIONS } from '../auth/permissions.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { checkoutRateLimiter } from '../middleware/rateLimit.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { MAX_FILE_BYTES, openStoredFile } from '../services/attachment.service.js';
import { serveStoredFile } from '../services/file-response.js';
import { canPayInCrypto } from '../services/crypto/visitor.js';
import * as programs from '../services/programs.service.js';
import { successResponse } from '../utils/apiResponse.js';
import {
  enrollSchema,
  enrollmentDecisionSchema,
  enrollmentListSchema,
  programAdminListSchema,
  programCreateSchema,
  programListSchema,
  programUpdateSchema,
} from '../validators/programs.schema.js';

/**
 * Courses, internships and the other programs. Mounted at /programs.
 *
 * `/:slug` is declared last: it would otherwise answer for /me and /admin.
 */

const router = Router();

const wrap =
  (handler: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
    handler(req, res).catch(next);
  };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 4, fieldSize: 64 * 1024 },
}).single('cover');

const idOf = (req: Request) => z.string().min(1).max(40).parse(req.params.id);
const slugOf = (req: Request) => z.string().min(1).max(120).parse(req.params.slug);
const fileOf = (req: Request) => (req.file ? { originalName: req.file.originalname, buffer: req.file.buffer } : null);

function payloadOf(req: Request): unknown {
  if (typeof req.body?.payload !== 'string') throw new AppError('اطلاعات فرم ارسال نشده است.', 400);
  try {
    return JSON.parse(req.body.payload);
  } catch {
    throw new AppError('قالب اطلاعات فرم نامعتبر است.', 400);
  }
}

async function sendCover(res: Response, id: string, includeHidden: boolean) {
  const image = await programs.getCover(id, includeHidden);
  const object = await openStoredFile(image.storedName);
  serveStoredFile(res, object, { ...image, disposition: 'inline' });
}

// --- Public -----------------------------------------------------------------

router.get(
  '/',
  wrap(async (req, res) => {
    successResponse(res, await programs.listPublic(programListSchema.parse(req.query)));
  }),
);

router.get('/cover/:id', wrap(async (req, res) => sendCover(res, idOf(req), false)));

// --- The member -------------------------------------------------------------

router.get(
  '/me/enrollments',
  authenticate,
  wrap(async (req, res) => {
    successResponse(res, await programs.listMine(req.user!.userId));
  }),
);

router.post(
  '/me/enrollments/:id/cancel',
  authenticate,
  wrap(async (req, res) => {
    await programs.cancelMine(req.user!.userId, idOf(req));
    successResponse(res, { ok: true }, 'ثبت‌نام لغو شد.');
  }),
);

// --- The desk ---------------------------------------------------------------

const desk = [authenticate, requirePermission(PERMISSIONS.programs)] as const;

router.get(
  '/admin',
  ...desk,
  wrap(async (req, res) => {
    successResponse(res, await programs.listAll(programAdminListSchema.parse(req.query)));
  }),
);

router.post(
  '/admin',
  ...desk,
  upload,
  wrap(async (req, res) => {
    const input = programCreateSchema.parse(payloadOf(req));
    successResponse(res, await programs.createProgram(req.user!.userId, input, fileOf(req)), 'ذخیره شد.', 201);
  }),
);

router.get('/admin/cover/:id', ...desk, wrap(async (req, res) => sendCover(res, idOf(req), true)));

router.patch(
  '/admin/enrollments/:id',
  ...desk,
  wrap(async (req, res) => {
    const { status } = enrollmentDecisionSchema.parse(req.body);
    await programs.decideEnrollment(req.user!.userId, idOf(req), status);
    successResponse(res, { ok: true }, 'ذخیره شد.');
  }),
);

router.get(
  '/admin/:id/enrollments',
  ...desk,
  wrap(async (req, res) => {
    successResponse(res, await programs.listEnrollments(idOf(req), enrollmentListSchema.parse(req.query)));
  }),
);

router.patch(
  '/admin/:id',
  ...desk,
  upload,
  wrap(async (req, res) => {
    const input = programUpdateSchema.parse(payloadOf(req));
    successResponse(res, await programs.updateProgram(idOf(req), input, fileOf(req)), 'ذخیره شد.');
  }),
);

router.delete(
  '/admin/:id',
  ...desk,
  wrap(async (req, res) => {
    await programs.removeProgram(idOf(req));
    successResponse(res, { ok: true }, 'حذف شد.');
  }),
);

// --- One program ------------------------------------------------------------

router.get(
  '/:slug',
  wrap(async (req, res) => {
    successResponse(res, await programs.getPublic(slugOf(req)));
  }),
);

router.post(
  '/:slug/enroll',
  checkoutRateLimiter,
  authenticate,
  wrap(async (req, res) => {
    const input = enrollSchema.parse(req.body);
    successResponse(res, await programs.enroll(req.user!.userId, slugOf(req), input, await canPayInCrypto(req)), 'ثبت‌نام انجام شد.', 201);
  }),
);

export default router;
