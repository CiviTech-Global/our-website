import { z } from 'zod';
import { normalizeIranMobile } from '../utils/persian.js';
import { attributionFieldsSchema } from './attribution.schema.js';

/**
 * Normalises to the canonical 09xxxxxxxxx form at the edge.
 *
 * This matters more than it looks: the OTP record is keyed by a hash of the
 * number, so «+989121234567» on send and «09121234567» on verify would be two
 * different keys and the code would never match. Normalising in the schema
 * means both endpoints see the same string without either remembering to.
 */
const iranMobile = z
  .string()
  .min(1, 'شماره تماس الزامی است')
  .transform((value, ctx) => {
    const normalized = normalizeIranMobile(value);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'شماره تماس باید به فرمت ۰۹xxxxxxxxx باشد' });
      return z.NEVER;
    }
    return normalized;
  });

export const otpSendSchema = z.object({
  phone: iranMobile,
});

export type OtpSendInput = z.infer<typeof otpSendSchema>;

export const otpVerifySchema = z.object({
  phone: iranMobile,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'کد تأیید باید ۶ رقم باشد'),
});

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

export const submitRequestSchema = z.object({
  productSlug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/, 'شناسه محصول نامعتبر است'),
  // One of the two, decided by the service rather than here: with a gateway
  // the token is mandatory, and without one it cannot exist. A schema cannot
  // see the deployment's configuration, so it accepts either and the service
  // refuses the wrong one.
  phoneToken: z.string().min(1).optional(),
  phone: iranMobile.optional(),
  // Answers are shaped per product, so they cannot be typed here. The real
  // validation happens in validateAnswers() against the product's field list;
  // this only bounds the payload so a malformed body fails cheaply.
  answers: z.record(z.string(), z.unknown()),
  email: z.string().email('ایمیل نامعتبر است').max(200).optional().nullable(),
  // Optional link to the shared Business record. Honoured only for a signed-in
  // caller who owns or belongs to that business; ignored for guests — the
  // service decides, the schema only bounds the value.
  businessId: z.string().trim().min(1).max(40).optional(),

  // Where the visitor came from (W7). Optional and anonymous-safe; recorded
  // against the created request by attribution.service.
  ...attributionFieldsSchema.shape,
});

export type SubmitRequestBody = z.infer<typeof submitRequestSchema>;

export const productSlugParamSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(/^[a-z0-9-]+$/),
});

export const trackingCodeParamSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{6,16}$/, 'کد پیگیری نامعتبر است')
    .transform((value) => value.toUpperCase()),
});
