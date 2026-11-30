import { Router } from 'express';
import { z } from 'zod';
import { optionalAuth } from '../middleware/authenticate.js';
import { publicEventRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import * as events from '../services/business-event.service.js';

/**
 * The public event beacon (W7): POST /api/v1/events.
 *
 * Unauthenticated by design — a page view happens before anyone signs in —
 * so the actor comes from optionalAuth when a token happens to be present,
 * and the rate limiter is load-bearing rather than decorative.
 *
 * Every well-formed body answers 204, including one naming a business that
 * does not exist (see business-event.service.ts): the endpoint reports
 * nothing back, so it must reveal nothing back either.
 */

const eventSchema = z.object({
  businessId: z.string().trim().min(1).max(40),
  // VIEW, CALL and CLICK only. MESSAGE and ORDER are reserved for the
  // internal producers that actually create messages and orders.
  kind: z.enum(['VIEW', 'CALL', 'CLICK']),
  subjectType: z.string().trim().max(40).optional(),
  subjectId: z.string().trim().max(40).optional(),
});

const router = Router();

router.post(
  '/',
  publicEventRateLimiter,
  optionalAuth,
  validate(eventSchema),
  async (req, res, next) => {
    try {
      const input = req.body as z.infer<typeof eventSchema>;
      await events.recordPublicEvent(input, req.user?.userId);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  },
);

export default router;
