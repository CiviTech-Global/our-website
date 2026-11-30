import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../auth/permissions.js';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { validate } from '../middleware/validate.js';
import { successResponse } from '../utils/apiResponse.js';
import { getScorecard } from '../services/scorecard.service.js';

/**
 * The weekly scorecard (W8) — the one screen the Monday review runs from.
 *
 * Mounted at /admin/scorecard, BEFORE the /admin router: that router guards
 * everything under it with the `users` permission, which the people reading
 * the scorecard do not necessarily hold.
 */

const router = Router();

const scorecardQuerySchema = z.object({
  /** Any calendar date; the ISO week (Tehran) containing it is reported. */
  week: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
    .refine((value) => !Number.isNaN(new Date(`${value}T12:00:00Z`).getTime()), 'YYYY-MM-DD')
    .optional(),
});

/**
 * The scorecard for one week — the frozen snapshot when the worker has taken
 * one, a live computation otherwise — plus the stored weeks for navigation.
 * Same permission as the admin dashboard: it is that dashboard's weekly view.
 */
router.get(
  '/',
  authenticate,
  requirePermission(PERMISSIONS.analytics),
  validate({ query: scorecardQuerySchema }),
  async (req, res, next) => {
    try {
      // Live numbers move as data lands; never serve a shared cached copy.
      res.setHeader('Cache-Control', 'no-store');
      successResponse(res, await getScorecard(req.query.week as string | undefined));
    } catch (error) {
      next(error);
    }
  },
);

export default router;
