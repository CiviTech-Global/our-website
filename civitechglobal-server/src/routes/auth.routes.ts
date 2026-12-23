import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import {
  accountEmailRateLimiter,
  credentialRateLimiter,
  refreshRateLimiter,
} from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  mfaCodeSchema,
  deleteAccountSchema,
  mfaSetupBeginSchema,
  mfaSetupConfirmSchema,
  mfaVerifySchema,
  verifyEmailSchema,
} from '../validators/auth.schema.js';

const router = Router();

router.post('/register', credentialRateLimiter, validate(registerSchema), authController.register);
router.post('/login', credentialRateLimiter, validate(loginSchema), authController.login);
router.post('/refresh', refreshRateLimiter, authController.refresh);
router.post('/logout', authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);
router.post(
  '/change-password',
  authenticate,
  credentialRateLimiter,
  validate(changePasswordSchema),
  authController.changePassword,
);
router.post(
  '/forgot-password',
  accountEmailRateLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  // Credential-tight rather than email-tight: this one sends nothing, but it
  // does accept guesses at a live token.
  credentialRateLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);
router.post(
  '/verify-email',
  credentialRateLimiter,
  validate(verifyEmailSchema),
  authController.verifyEmail
);
router.post(
  '/send-verification',
  authenticate,
  accountEmailRateLimiter,
  authController.sendVerificationEmail
);

// Second step of sign-in. Rate limited like a credential, because that is
// what a six-digit code is.
router.post(
  '/mfa/verify',
  credentialRateLimiter,
  validate(mfaVerifySchema),
  authController.verifyMfa
);

// The same step for an account staff require it on that has none yet.
router.post('/mfa/setup/begin', credentialRateLimiter, validate(mfaSetupBeginSchema), authController.mfaSetupBegin);
router.post(
  '/mfa/setup/confirm',
  credentialRateLimiter,
  validate(mfaSetupConfirmSchema),
  authController.mfaSetupConfirm
);

// Enrolment and removal, all requiring a live session.
router.get('/mfa', authenticate, authController.mfaStatus);
router.post('/mfa/begin', authenticate, authController.mfaBegin);
router.post(
  '/mfa/confirm',
  authenticate,
  credentialRateLimiter,
  validate(mfaCodeSchema),
  authController.mfaConfirm
);
router.post(
  '/mfa/disable',
  authenticate,
  credentialRateLimiter,
  validate(mfaCodeSchema),
  authController.mfaDisable
);

router.get('/me', authenticate, authController.getMe);
// Closing the account: what still blocks it, then the act itself. Rate limited
// like a credential, because the password and code are guesses all the same.
router.get('/me/deletion', authenticate, authController.deletionStatus);
router.post(
  '/delete-account',
  authenticate,
  credentialRateLimiter,
  validate(deleteAccountSchema),
  authController.deleteAccount,
);
router.put('/me', authenticate, validate(updateProfileSchema), authController.updateMe);

export default router;
