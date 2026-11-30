import { Router, type Request } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { PERMISSIONS } from '../auth/permissions.js';
import { authenticate } from '../middleware/authenticate.js';
import { AppError } from '../middleware/errorHandler.js';
import { publicCache } from '../middleware/cacheControl.js';
import { projectSubmitRateLimiter } from '../middleware/rateLimit.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import { successResponse } from '../utils/apiResponse.js';
import { MAX_FILE_BYTES, openStoredFile } from '../services/attachment.service.js';
import { serveStoredFile } from '../services/file-response.js';
import * as experts from '../services/experts.service.js';
import * as consultations from '../services/consultation.service.js';
import { memberAccountSchema } from '../validators/accounts.schema.js';
import { attributionFieldsSchema } from '../validators/attribution.schema.js';
import { profileLink } from '../validators/marketplace.schema.js';

/**
 * The club of experts, and the consultations they give.
 *
 * Two halves of one idea, so one router: the club is how somebody decides who
 * to talk to, and the request is how they ask. Reads are public and cached;
 * the editorial side sits behind `experts`, and the queue behind
 * `consultations`, because keeping a directory current and ringing people back
 * are different jobs for different desks.
 */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 4, fieldSize: 64 * 1024 },
});

const router = Router();

const trimmed = (max: number) => z.string().trim().max(max);
const optionalUrl = z.union([z.literal(''), z.string().trim().url('نشانی معتبر نیست')]).optional();

/** Iranian mobile, the same rule the insurance intake uses. */
const phone = z
  .string()
  .trim()
  .regex(/^09\d{9}$/, 'شمارهٔ تماس باید به فرمت ۰۹xxxxxxxxx باشد');

const requestSchema = z.object({
  fullName: trimmed(120).min(2, 'نام الزامی است'),
  phone,
  email: z.union([z.literal(''), z.string().trim().email('ایمیل معتبر نیست')]).optional(),
  topic: z.enum(['CAREER', 'TECHNICAL', 'STARTING_OUT', 'HIRING', 'OTHER']),
  preferredMode: z.enum(['ONLINE', 'PHONE', 'IN_PERSON']).optional(),
  goal: trimmed(2000).optional(),
  background: trimmed(1000).optional(),
  expertSlug: trimmed(80).optional(),
  availability: z
    .array(
      z.object({
        day: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'تاریخ نامعتبر است'),
        part: z.enum(['MORNING', 'AFTERNOON', 'EVENING']),
      })
    )
    .min(1, 'حداقل یک بازهٔ زمانی انتخاب کنید')
    .max(6),
  // Optional link to the shared Business record. Honoured only for a
  // signed-in caller who owns or belongs to that business; ignored for
  // guests — the service decides, the schema only bounds the value.
  businessId: trimmed(40).min(1).optional(),
  // Where the visitor came from (W7). Optional and anonymous-safe; recorded
  // against the created request by attribution.service.
  ...attributionFieldsSchema.shape,
});

/** Toman per hour. Blank clears it; the service decides whether it may be blank. */
const hourlyFee = z
  .preprocess(
    (value) => (value === '' || value === null ? null : value),
    z.coerce.bigint().positive('هزینه باید بیشتر از صفر باشد').max(10_000_000_000n, 'هزینه بیش از حد است').nullable(),
  )
  .optional();

const githubLink = z.union([z.literal(''), profileLink('github.com', 'نشانی گیت‌هاب معتبر نیست')]).optional();
const linkedinLink = z.union([z.literal(''), profileLink('linkedin.com', 'نشانی لینکدین معتبر نیست')]).optional();

/** What an expert may change on their own profile. */
const ownExpertSchema = z.object({
  fullName: trimmed(120).min(2, 'نام الزامی است').optional(),
  headline: trimmed(160).min(2, 'عنوان الزامی است').optional(),
  bio: trimmed(4000).optional(),
  // 100 leaves room for a descriptive Persian phrase; keep in step with the web's EXPERT_TAG_LIMITS.
  specialities: z.array(trimmed(100).max(100, 'هر تخصص حداکثر ۱۰۰ نویسه است')).max(20, 'حداکثر ۲۰ تخصص').optional(),
  languages: z.array(trimmed(40)).max(10).optional(),
  yearsExperience: z.coerce.number().int().min(0).max(70).nullable().optional(),
  linkedinUrl: linkedinLink,
  githubUrl: githubLink,
  websiteUrl: optionalUrl,
  hourlyFee,
  acceptsConsultations: z.coerce.boolean().optional(),
});

const expertSchema = ownExpertSchema.extend({
  fullName: trimmed(120).min(2, 'نام الزامی است'),
  headline: trimmed(160).min(2, 'عنوان الزامی است'),
  /** The organisation the expert comes from, such as a partner company. Blank clears it. */
  affiliation: z.union([z.literal(''), trimmed(160)]).nullable().optional(),
  slug: trimmed(80).optional(),
  featured: z.coerce.boolean().optional(),
  published: z.coerce.boolean().optional(),
  /**
   * A member account to open for the expert, whose credentials staff hand
   * over. On create, or on an existing profile that has none yet.
   */
  account: memberAccountSchema.partial({ firstName: true, lastName: true }).optional(),
});

const expertReviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNote: trimmed(1000).optional(),
});

const staffUpdateSchema = z.object({
  status: z.enum(['NEW', 'CONTACTED', 'SCHEDULED', 'COMPLETED', 'NO_ANSWER', 'CANCELLED']).optional(),
  staffNote: z.union([z.literal(''), trimmed(2000)]).nullable().optional(),
  scheduledAt: z.string().trim().datetime().nullable().optional(),
  assignedToId: z.string().trim().nullable().optional(),
});

const queueSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  status: trimmed(30).optional(),
  expertId: trimmed(40).optional(),
  search: trimmed(120).optional(),
});

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string' || !value) throw new AppError('شناسه نامعتبر است.', 400);
  return value;
}

/** Multipart carries the structured half as one JSON field, as elsewhere here. */
function payloadOf(req: Request): unknown {
  const raw = typeof req.body?.payload === 'string' ? req.body.payload : null;
  if (!raw) throw new AppError('اطلاعات فرم ارسال نشده است.', 400);
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError('قالب اطلاعات فرم نامعتبر است.', 400);
  }
}

const fileOf = (req: Request) =>
  req.file ? { originalName: req.file.originalname, buffer: req.file.buffer } : null;

const wrap =
  (handler: (req: Request, res: import('express').Response) => Promise<void>) =>
  (req: Request, res: import('express').Response, next: import('express').NextFunction) => {
    handler(req, res).catch(next);
  };

// --- Public: the club ------------------------------------------------------

const cached = publicCache({ maxAgeSeconds: 300, staleWhileRevalidateSeconds: 3600 });

router.get(
  '/experts',
  cached,
  wrap(async (_req, res) => {
    successResponse(res, await experts.listPublicExperts());
  })
);

router.get(
  '/experts/:slug',
  cached,
  wrap(async (req, res) => {
    successResponse(res, await experts.getPublicExpert(param(req, 'slug')));
  })
);

router.get(
  '/experts/:id/photo',
  cached,
  wrap(async (req, res) => {
    const image = await experts.getPhoto(param(req, 'id'));
    serveStoredFile(res, await openStoredFile(image.storedName), { ...image, disposition: 'inline' });
  })
);

// --- Members: their own consultant profile ---------------------------------

router.get(
  '/me/expert',
  authenticate,
  wrap(async (req, res) => {
    successResponse(res, await experts.getOwnExpert(req.user!.userId));
  })
);

router.get(
  '/me/expert/photo',
  authenticate,
  wrap(async (req, res) => {
    const image = await experts.getOwnPhoto(req.user!.userId);
    serveStoredFile(res, await openStoredFile(image.storedName), { ...image, disposition: 'inline' });
  })
);

router.put(
  '/me/expert',
  authenticate,
  upload.single('photo'),
  wrap(async (req, res) => {
    const input = ownExpertSchema.parse(payloadOf(req));
    const result = await experts.saveOwnExpert(req.user!.userId, input as never, fileOf(req));
    successResponse(
      res,
      result,
      result.moderationStatus === 'PENDING_REVIEW' ? 'پروفایل برای بررسی ارسال شد.' : 'ذخیره شد.',
    );
  })
);

// --- Public: asking for a consultation -------------------------------------

router.post(
  '/requests',
  // The same limiter the project intake uses: a public form that writes a row
  // is the shape somebody scripts.
  projectSubmitRateLimiter,
  validate({ body: requestSchema }),
  wrap(async (req, res) => {
    const result = await consultations.createRequest(
      {
        ...(req.body as Record<string, unknown>),
        attribution: {
          utmSource: req.body.utmSource,
          utmMedium: req.body.utmMedium,
          utmCampaign: req.body.utmCampaign,
          utmTerm: req.body.utmTerm,
          utmContent: req.body.utmContent,
          landingPath: req.body.landingPath,
          // The header, not the body: the client cannot forget to send it.
          referrer: req.get('referer'),
        },
      } as never,
      new Date(),
      req.user?.userId,
    );
    successResponse(res, result, 'درخواست مشاوره ثبت شد. کد رهگیری را نگه دارید.', 201);
  })
);

router.get(
  '/requests/:code',
  wrap(async (req, res) => {
    successResponse(res, await consultations.trackRequest(param(req, 'code')));
  })
);

router.post(
  '/requests/:code/cancel',
  wrap(async (req, res) => {
    successResponse(res, await consultations.cancelRequest(param(req, 'code')), 'درخواست لغو شد.');
  })
);

// --- Staff: the directory --------------------------------------------------

const canEditExperts = [authenticate, requirePermission(PERMISSIONS.experts)] as const;
const canHandleConsultations = [authenticate, requirePermission(PERMISSIONS.consultations)] as const;

router.get(
  '/admin/experts',
  ...canEditExperts,
  wrap(async (_req, res) => {
    successResponse(res, await experts.listAllExperts());
  })
);

/** An unpublished profile's photo, which the public route will not serve. */
router.get(
  '/admin/experts/:id/photo',
  ...canEditExperts,
  wrap(async (req, res) => {
    const image = await experts.getPhoto(param(req, 'id'), true);
    serveStoredFile(res, await openStoredFile(image.storedName), { ...image, disposition: 'inline' });
  })
);

router.post(
  '/admin/experts',
  ...canEditExperts,
  upload.single('photo'),
  wrap(async (req, res) => {
    const { account, ...input } = expertSchema.parse(payloadOf(req));
    const created = await experts.createExpert(input as never, fileOf(req), {
      staffId: req.user!.userId,
      account: account as never,
    });
    successResponse(res, created, 'ذخیره شد.', 201);
  })
);

router.patch(
  '/admin/experts/:id',
  ...canEditExperts,
  upload.single('photo'),
  wrap(async (req, res) => {
    const { account, ...input } = expertSchema.partial().parse(payloadOf(req));
    const updated = await experts.updateExpert(param(req, 'id'), input as never, fileOf(req), {
      staffId: req.user!.userId,
      account: account as never,
    });
    successResponse(res, updated, 'ذخیره شد.');
  })
);

/** A profile a member submitted: publish it, or send it back with a reason. */
router.post(
  '/admin/experts/:id/review',
  ...canEditExperts,
  validate({ body: expertReviewSchema }),
  wrap(async (req, res) => {
    const { decision, reviewNote } = req.body as z.infer<typeof expertReviewSchema>;
    successResponse(res, await experts.reviewExpert(param(req, 'id'), decision, reviewNote), 'ثبت شد.');
  })
);

router.post(
  '/admin/experts/reorder',
  ...canEditExperts,
  validate({ body: z.object({ ids: z.array(z.string().trim().min(1)).min(1) }) }),
  wrap(async (req, res) => {
    successResponse(res, await experts.reorderExperts(req.body.ids as string[]), 'ترتیب ذخیره شد.');
  })
);

router.delete(
  '/admin/experts/:id',
  ...canEditExperts,
  wrap(async (req, res) => {
    successResponse(res, await experts.deleteExpert(param(req, 'id')), 'حذف شد.');
  })
);

// --- Staff: the queue ------------------------------------------------------

router.get(
  '/admin/requests',
  ...canHandleConsultations,
  validate({ query: queueSchema }),
  wrap(async (req, res) => {
    successResponse(res, await consultations.listForStaff(req.query as never));
  })
);

router.patch(
  '/admin/requests/:id',
  ...canHandleConsultations,
  validate({ body: staffUpdateSchema }),
  wrap(async (req, res) => {
    const result = await consultations.updateForStaff(
      param(req, 'id'),
      req.body as never,
      req.user!.userId
    );
    successResponse(res, result, 'ثبت شد.');
  })
);

export default router;
