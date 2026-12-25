import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { successResponse } from '../utils/apiResponse.js';
import { AppError } from '../middleware/errorHandler.js';
import { areBrowserKeys, isPushEndpoint, packSubscription } from '../services/push/webpush.js';
import { checkNotices, registerDevice, unregisterBrowser, unregisterDevice } from '../services/push-devices.service.js';

/**
 * The phones and browsers an account's notifications reach; see
 * services/push-devices.service.ts. A device is registered for the account
 * presenting the session, never named by the caller.
 */

const common = {
  appVersion: z.string().trim().max(40).optional(),
  language: z.string().trim().max(8).optional(),
};

const phoneSchema = z.object({
  provider: z.literal('poll'),
  /** The phone's own secret: 32 random bytes in hex. */
  token: z.string().regex(/^[0-9a-f]{64}$/),
  platform: z.enum(['android', 'ios']),
  ...common,
});

const endpoint = z.string().max(1024).refine(isPushEndpoint, 'Unknown push service');

const browserSchema = z
  .object({ endpoint, p256dh: z.string().max(120), auth: z.string().max(40), ...common })
  .refine((body) => areBrowserKeys(body.p256dh, body.auth), 'Not a push subscription');

const checkSchema = z.object({
  token: phoneSchema.shape.token,
  since: z.iso.datetime().nullish(),
});

const router = Router();

/**
 * A phone in somebody's pocket asks for its notices. Its own token is the
 * proof, in the body so that no log of addresses keeps it. 404 means nobody
 * is signed in on it any more, and it stops asking.
 */
router.post('/check', validate(checkSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token, since } = req.body as z.infer<typeof checkSchema>;
    const notices = await checkNotices(token, since ? new Date(since) : null);
    if (!notices) throw new AppError('Unknown device', 404);
    successResponse(res, notices);
  } catch (error) {
    next(error);
  }
});

router.use(authenticate);

router.post('/devices', validate(phoneSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await registerDevice(req.user!.userId, req.body as z.infer<typeof phoneSchema>);
    successResponse(res, null);
  } catch (error) {
    next(error);
  }
});

router.delete('/devices/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = typeof req.params.token === 'string' ? req.params.token : '';
    // Deleting what is not there is still the state asked for: no error.
    if (token) await unregisterDevice(req.user!.userId, token);
    successResponse(res, null);
  } catch (error) {
    next(error);
  }
});

router.post('/browser', validate(browserSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { language, appVersion, ...subscription } = req.body as z.infer<typeof browserSchema>;
    await registerDevice(req.user!.userId, {
      provider: 'webpush',
      token: packSubscription(subscription),
      platform: 'web',
      language,
      appVersion,
    });
    successResponse(res, null);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/browser/off',
  validate(z.object({ endpoint })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await unregisterBrowser(req.user!.userId, (req.body as { endpoint: string }).endpoint);
      successResponse(res, null);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
