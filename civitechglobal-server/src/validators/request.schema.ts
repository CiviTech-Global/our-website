import { z } from 'zod';
import { paginationQuerySchema } from './common.schema.js';

/**
 * Every LeadStatus, in the order the Postgres enum was built: the five
 * original statuses first, then the W4 pipeline statuses appended by a later
 * migration. Postgres appended QUOTED/WON/LOST at the END of the enum, so
 * this list's order is for humans only — never sort rows by enum ordinal.
 */
export const LEAD_STATUSES = [
  'NEW',
  'CONTACTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'QUOTED',
  'WON',
  'LOST',
] as const;
export const REQUEST_SOURCES = ['WEB', 'TELEGRAM'] as const;

/** Express gives repeated query params as arrays; collapse to the first. */
const single = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((val) => (Array.isArray(val) ? val[0] : val), schema);

export const requestListQuerySchema = paginationQuerySchema.extend({
  status: single(z.enum(LEAD_STATUSES)).optional(),
  source: single(z.enum(REQUEST_SOURCES)).optional(),
  productSlug: single(z.string().min(1).max(100)).optional(),
  search: single(z.string().trim().max(120)).optional(),
});

export type RequestListQuery = z.infer<typeof requestListQuerySchema>;

/**
 * Money crosses the wire as a decimal string, as on the project intake:
 * IEEE-754 loses integer precision above 2^53 and IRT amounts reach that.
 */
const money = z
  .string()
  .trim()
  .regex(/^\d{1,15}$/, 'مبلغ باید عددی صحیح و بدون علامت باشد')
  .transform((value) => BigInt(value));

/**
 * A status change, plus the sales fields the target status needs (W4).
 *
 * Which fields are REQUIRED for which status is the service's decision —
 * the schema only bounds the shapes so a malformed body fails cheaply.
 */
export const updateRequestStatusSchema = z.object({
  status: z.enum(LEAD_STATUSES),
  /** IRT minor units; required to reach WON (or already set from QUOTED). */
  premiumAmount: money.optional(),
  /** IRT minor units; required to reach WON. */
  commissionAmount: money.optional(),
  /** ISO 8601 instant; optional on WON — drives the renewal reminders. */
  policyExpiresAt: z.string().datetime().optional(),
});

export type UpdateRequestStatusInput = z.infer<typeof updateRequestStatusSchema>;

export const assignRequestSchema = z.object({
  assignedToId: z.string().min(1).nullable(),
});

export type AssignRequestInput = z.infer<typeof assignRequestSchema>;

export const scheduleCallbackSchema = z.object({
  /** ISO 8601 instant, or null to clear a previously scheduled call. */
  scheduledAt: z.string().datetime().nullable(),
});

export type ScheduleCallbackInput = z.infer<typeof scheduleCallbackSchema>;
