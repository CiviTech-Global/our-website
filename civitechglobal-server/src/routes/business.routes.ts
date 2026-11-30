import { Router, type NextFunction, type Request, type Response } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { PERMISSIONS } from '../auth/permissions.js';
import { AppError } from '../middleware/errorHandler.js';
import { validate } from '../middleware/validate.js';
import { successResponse } from '../utils/apiResponse.js';
import * as overview from '../services/business-overview.service.js';
import { addBusinessMemberSchema } from '../validators/business.schema.js';

/**
 * The shared Business record, staff side.
 *
 * One screen's worth of API: everything attached to a business, and the team
 * that runs it. Not feature-gated like /trademaster — the footprint spans
 * every module, most of which are live — but behind the same permission the
 * shop desk already holds, plus marketplace-ops for desks that manage
 * accounts rather than review listings.
 */

const router = Router();

const canManage = [authenticate, requirePermission(PERMISSIONS.tradeMaster, PERMISSIONS.marketplaceOps)] as const;

type Handler = (req: Request, res: Response) => Promise<void>;
const wrap =
  (handler: Handler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res).catch(next);
  };

function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string' || !value) throw new AppError('شناسه نامعتبر است.', 400);
  return value;
}

/** One merchant's whole footprint: the record, the team, per-module counts and recent rows. */
router.get(
  '/admin/:id/overview',
  ...canManage,
  wrap(async (req, res) => {
    successResponse(res, await overview.getBusinessOverview(param(req, 'id')));
  })
);

// --- The team ---------------------------------------------------------------

router.get(
  '/admin/:id/members',
  ...canManage,
  wrap(async (req, res) => {
    successResponse(res, await overview.listMembers(param(req, 'id')));
  })
);

router.post(
  '/admin/:id/members',
  ...canManage,
  validate({ body: addBusinessMemberSchema }),
  wrap(async (req, res) => {
    const { userId, role } = req.body as import('zod').infer<typeof addBusinessMemberSchema>;
    const member = await overview.addMember(param(req, 'id'), userId, role);
    successResponse(res, member, 'عضو ثبت شد.', 201);
  })
);

router.delete(
  '/admin/:id/members/:userId',
  ...canManage,
  wrap(async (req, res) => {
    successResponse(res, await overview.removeMember(param(req, 'id'), param(req, 'userId')), 'عضو حذف شد.');
  })
);

export default router;
