import { z } from 'zod';
import { toLatinDigits } from '../services/trademaster-common.js';

/**
 * Wire formats for staff-issued payment requests.
 *
 * Money is a digit string (Persian digits accepted) and BigInt in the
 * service, as everywhere else on this API. The Sheba is normalised to its
 * canonical form — no separators, uppercase — before it reaches the service.
 */

const latinDigits = (value: unknown) => (typeof value === 'string' ? toLatinDigits(value) : value);

export const money = z.preprocess(
  latinDigits,
  z
    .string()
    .trim()
    .transform((value) => value.replace(/[,،٬\s]/g, ''))
    .pipe(z.string().regex(/^\d{1,15}$/, 'مبلغ باید عددی صحیح باشد'))
    .transform((value) => BigInt(value)),
);

export const sheba = z.preprocess(
  latinDigits,
  z
    .string()
    .trim()
    .max(40)
    .transform((value) => value.replace(/[\s-]/g, '').toUpperCase())
    .pipe(z.string().regex(/^IR\d{24}$/, 'شماره شبا معتبر نیست')),
);

/** The payer's language, so the gateway brings them back to the page they left. */
export const payRequestSchema = z.object({
  locale: z.enum(['fa', 'en', 'tr', 'de', 'fr', 'es']).default('fa'),
  method: z.enum(['card', 'crypto']).default('card'),
});

/** An hour to ninety days. */
const linkHours = z.number().int().min(1, 'مدت اعتبار نامعتبر است').max(24 * 90, 'مدت اعتبار نامعتبر است');

/** What staff may change on a link that already exists; the service says when. */
export const paymentRequestUpdateSchema = z
  .object({
    /** Counted from now. Null: no end. */
    expiresInHours: linkHours.nullable().optional(),
    cancelled: z.boolean().optional(),
    allowUploads: z.boolean().optional(),
    title: z.string().trim().min(3, 'عنوان باید دست‌کم ۳ نویسه باشد').max(200).optional(),
    description: z.string().trim().max(1000).optional(),
    amount: money.refine((value) => value > 0n, 'مبلغ باید بیشتر از صفر باشد').optional(),
    customerName: z.string().trim().max(120).optional(),
    customerPhone: z.string().trim().max(30).optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'هیچ تغییری ارسال نشده است');

/** One line of an itemised invoice. The total is computed server-side. */
export const paymentRequestItemSchema = z.object({
  description: z.string().trim().min(1, 'شرح ردیف لازم است').max(200),
  quantity: z.coerce.number().int().min(1).max(10000).default(1),
  unitAmount: money.refine((value) => value > 0n, 'مبلغ باید بیشتر از صفر باشد'),
});

export const paymentRequestCreateSchema = z
  .object({
    title: z.string().trim().min(3, 'عنوان باید دست‌کم ۳ نویسه باشد').max(200),
    description: z.string().trim().max(1000).optional(),
    /**
     * The one-line bill's amount. With `items` it is computed from the lines
     * (+ VAT) and must be left out, so a total can never disagree with them.
     */
    amount: money.refine((value) => value > 0n, 'مبلغ باید بیشتر از صفر باشد').optional(),
    /** Invoice lines; their sum (+ vatAmount) becomes the amount. */
    items: z.array(paymentRequestItemSchema).min(1).max(50).optional(),
    /** VAT, already inside the computed amount — shown as its own line. */
    vatAmount: money.refine((value) => value >= 0n, 'مبلغ مالیات نمی‌تواند منفی باشد').optional(),
    /** Which revenue stream a settled payment books to; derived from links when absent. */
    revenueStream: z
      .enum([
        'BUSINESS_PLAN',
        'USER_PLAN',
        'MARKETPLACE_COMMISSION',
        'CONSULTATION_COMMISSION',
        'FREELANCE_FEE',
        'BOOST',
        'INSURANCE_COMMISSION',
        'SOFTWARE',
        'TRAINING',
      ])
      .optional(),
    currency: z.literal('IRT').default('IRT'),
    /** The member being billed, when they have an account. */
    payerUserId: z.string().trim().min(1).max(40).optional(),
    /** What it pays for, where there is a row to point at. */
    consultationRequestId: z.string().trim().min(1).max(40).optional(),
    awardId: z.string().trim().min(1).max(40).optional(),
    /** The partner's share settles to this Sheba at the gateway. */
    beneficiaryIban: sheba.optional(),
    beneficiaryName: z.string().trim().min(2).max(120).optional(),
    /** Whose share it carries, picked from the accounts here. */
    payee: z.string().regex(/^(user|company|shop|expert):[a-z0-9]{1,40}$/i, 'دریافت‌کنندهٔ سهم معتبر نیست').optional(),
    /** How long the link works. Absent: it never ends. */
    expiresInHours: linkHours.optional(),
    /** Who it was made for, for our own records. */
    customerName: z.string().trim().max(120).optional(),
    customerPhone: z.string().trim().max(30).optional(),
    allowUploads: z.boolean().optional(),
  })
  .strict()
  .refine((body) => !(body.consultationRequestId && body.awardId), {
    message: 'یک صورتحساب فقط برای یک مورد است',
    path: ['awardId'],
  })
  .refine((body) => Boolean(body.items?.length) !== Boolean(body.amount !== undefined), {
    message: 'یا مبلغ کلی، یا ردیف‌های صورتحساب — نه هر دو، نه هیچ‌کدام',
    path: ['items'],
  })
  .refine((body) => body.vatAmount === undefined || Boolean(body.items?.length), {
    message: 'مالیات فقط روی صورتحساب ردیف‌دار معنا دارد',
    path: ['vatAmount'],
  });

export const paymentRequestListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
  paid: z.enum(['true', 'false']).optional(),
  state: z.enum(['ACTIVE', 'PAID', 'EXPIRED', 'CANCELLED']).optional(),
});

export const paymentRequestCodeSchema = z
  .string()
  .trim()
  .min(4, 'کد پرداخت معتبر نیست')
  .max(40)
  .regex(/^[A-Z0-9-]+$/i, 'کد پرداخت معتبر نیست');

export const paymentRequestConfirmSchema = z.object({
  reference: z.string().trim().min(1).max(100),
});

export const paymentTransactionsListSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['CREATED', 'PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED']).optional(),
  search: z.string().trim().max(120).optional(),
});
