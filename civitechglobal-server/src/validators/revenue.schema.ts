import { z } from 'zod';
import { money } from './payments.schema.js';

/**
 * Wire formats for the staff revenue record. Money follows the payments
 * schema: a digit string (Persian digits accepted) that becomes a BigInt.
 */

export const REVENUE_STREAMS = [
  'BUSINESS_PLAN',
  'USER_PLAN',
  'MARKETPLACE_COMMISSION',
  'CONSULTATION_COMMISSION',
  'FREELANCE_FEE',
  'BOOST',
  'INSURANCE_COMMISSION',
  'SOFTWARE',
  'TRAINING',
] as const;

/** A hand-entered revenue row: an insurance commission, a software invoice paid by transfer. */
export const revenueEntryCreateSchema = z
  .object({
    stream: z.enum(REVENUE_STREAMS),
    amount: money.refine((value) => value > 0n, 'مبلغ باید بیشتر از صفر باشد'),
    businessId: z.string().trim().min(1).max(40).optional(),
    userId: z.string().trim().min(1).max(40).optional(),
    /** Free-text origin; staff entries default to 'manual'. */
    source: z.string().trim().min(1).max(120).default('manual'),
    description: z.string().trim().max(1000).optional(),
    /** When the money was earned, if that is before today. */
    occurredAt: z.coerce.date().optional(),
  })
  .strict();

export const revenueListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  stream: z.enum(REVENUE_STREAMS).optional(),
  businessId: z.string().trim().min(1).max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
