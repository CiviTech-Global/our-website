import type { Request, Response, NextFunction } from 'express';
import * as requestService from '../services/request.service.js';
import { successResponse } from '../utils/apiResponse.js';
import type { RequestListQuery } from '../validators/request.schema.js';

function principalFrom(req: Request): requestService.RequestingPrincipal {
  return { userId: req.user!.userId, role: req.user!.role };
}

/**
 * BigInt does not survive JSON.stringify — it throws rather than guessing a
 * representation. Request rows carry the W4 money columns (premium, commission),
 * so every response that contains one serialises the amounts as decimal
 * strings, matching how they are accepted on the way in.
 */
function serialize<T>(value: T): unknown {
  return JSON.parse(
    JSON.stringify(value, (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v))
  );
}

export async function getAllRequests(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    successResponse(
      res,
      serialize(await requestService.getAllRequests(req.query as unknown as RequestListQuery, principalFrom(req))),
    );
  } catch (error) {
    next(error);
  }
}

export async function getRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const detail = await requestService.getRequestById(req.params.id as string, principalFrom(req));
    successResponse(res, serialize(detail));
  } catch (error) {
    next(error);
  }
}

export async function updateRequestStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await requestService.updateRequestStatus(
      req.params.id as string,
      {
        status: req.body.status,
        premiumAmount: req.body.premiumAmount,
        commissionAmount: req.body.commissionAmount,
        policyExpiresAt: req.body.policyExpiresAt ? new Date(req.body.policyExpiresAt) : undefined,
      },
      principalFrom(req),
    );
    successResponse(res, serialize(updated), 'Request status updated');
  } catch (error) {
    next(error);
  }
}

export async function assignRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await requestService.assignRequest(
      req.params.id as string,
      req.body.assignedToId,
      principalFrom(req),
    );
    successResponse(res, serialize(updated), 'Request assignment updated');
  } catch (error) {
    next(error);
  }
}

export async function scheduleCallback(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const scheduledAt = req.body.scheduledAt === null ? null : new Date(req.body.scheduledAt);
    const updated = await requestService.scheduleCallback(
      req.params.id as string,
      scheduledAt,
      principalFrom(req),
    );
    successResponse(res, serialize(updated), 'Callback scheduled');
  } catch (error) {
    next(error);
  }
}

export async function getRequestStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const stats = await requestService.getRequestStats(principalFrom(req));
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}
