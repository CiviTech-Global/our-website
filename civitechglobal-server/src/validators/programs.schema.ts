import { z } from 'zod';
import { money } from './payments.schema.js';
import { normalizeIranMobile, normalizePersianDigits } from '../utils/persian.js';

/** Wire formats for courses, internships and the other programs. */

export const PROGRAM_KINDS = ['COURSE', 'INTERNSHIP', 'PROJECT', 'WORKSHOP', 'OTHER'] as const;

const text = (max: number) => z.string().trim().max(max);

/** Absent leaves it alone, blank or null clears it. */
const clearableText = (max: number) =>
  text(max)
    .nullable()
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null));

const clearableDate = z
  .union([z.literal(''), z.null(), z.iso.date(), z.iso.datetime()])
  .optional()
  .transform((value) => (value === undefined ? undefined : value ? new Date(value) : null));

const fields = z
  .object({
    kind: z.enum(PROGRAM_KINDS),
    format: z.enum(['ONLINE', 'IN_PERSON', 'HYBRID']),
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']),
    title: text(160).min(3, 'عنوان باید دست‌کم ۳ نویسه باشد'),
    summary: text(400).min(10, 'معرفی کوتاه باید دست‌کم ۱۰ نویسه باشد'),
    description: clearableText(8000),
    instructor: clearableText(160),
    location: clearableText(200),
    schedule: clearableText(200),
    startsAt: clearableDate,
    endsAt: clearableDate,
    registrationClosesAt: clearableDate,
    /** Toman. Zero is free. */
    price: money,
    capacity: z.number().int().min(1, 'ظرفیت باید دست‌کم ۱ باشد').max(100_000).nullable().optional(),
  })
  .strict();

const datesInOrder = (value: { startsAt?: Date | null; endsAt?: Date | null }) =>
  !value.startsAt || !value.endsAt || value.endsAt >= value.startsAt;
const DATES_MESSAGE = { path: ['endsAt'], message: 'تاریخ پایان نمی‌تواند پیش از تاریخ شروع باشد' };

export const programCreateSchema = fields.refine(datesInOrder, DATES_MESSAGE);
export const programUpdateSchema = fields.partial().refine(datesInOrder, DATES_MESSAGE);

export type ProgramInput = z.infer<typeof programCreateSchema>;
export type ProgramPatch = z.infer<typeof programUpdateSchema>;

const page = z.coerce.number().int().min(1).default(1);

export const programListSchema = z.object({
  kind: z.enum(PROGRAM_KINDS).optional(),
  page,
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export const programAdminListSchema = programListSchema.extend({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED']).optional(),
});

export const enrollSchema = z
  .object({
    fullName: text(120).min(2, 'نام و نام خانوادگی را وارد کنید'),
    // An Iranian mobile in its usual form; a number from abroad as it was typed.
    phone: z
      .string()
      .trim()
      .transform((value) => normalizeIranMobile(value) ?? normalizePersianDigits(value).replace(/[\s()-]/g, ''))
      .pipe(z.string().regex(/^\+?\d{8,15}$/, 'شمارهٔ تماس معتبر نیست')),
    note: text(1000).optional(),
  })
  .strict();

export type EnrollInput = z.infer<typeof enrollSchema>;

export const enrollmentListSchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED']).optional(),
  page,
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const enrollmentDecisionSchema = z.object({ status: z.enum(['CONFIRMED', 'CANCELLED']) }).strict();
