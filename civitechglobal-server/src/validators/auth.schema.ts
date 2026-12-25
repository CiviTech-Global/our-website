import { z } from 'zod';
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_REQUIREMENTS,
  PASSWORD_COMPLEXITY_MESSAGE,
} from '../utils/passwordPolicy.js';

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, PASSWORD_COMPLEXITY_MESSAGE)
  .max(PASSWORD_MAX_LENGTH, PASSWORD_COMPLEXITY_MESSAGE)
  .regex(PASSWORD_REQUIREMENTS.lowercase, PASSWORD_COMPLEXITY_MESSAGE)
  .regex(PASSWORD_REQUIREMENTS.uppercase, PASSWORD_COMPLEXITY_MESSAGE)
  .regex(PASSWORD_REQUIREMENTS.digit, PASSWORD_COMPLEXITY_MESSAGE)
  .regex(PASSWORD_REQUIREMENTS.special, PASSWORD_COMPLEXITY_MESSAGE);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(200),
  newPassword: passwordSchema,
});

export const registerSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Invalid email address'),
    password: passwordSchema,
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    /**
     * A person, or a registered company (a legal entity). For a company the
     * names above are the person operating the account.
     */
    accountKind: z.enum(['INDIVIDUAL', 'COMPANY']).default('INDIVIDUAL'),
    companyName: z.string().trim().max(160).optional(),
    companyNationalId: z.string().trim().max(20).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.accountKind !== 'COMPANY') return;
    if (!value.companyName || value.companyName.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'نام شرکت الزامی است' });
    }
    const digits = (value.companyNationalId ?? '').replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/\D/g, '');
    if (!/^\d{11}$/.test(digits)) {
      ctx.addIssue({ code: 'custom', path: ['companyNationalId'], message: 'شناسهٔ ملی شرکت باید ۱۱ رقم باشد' });
    }
  });

export const loginSchema = z.object({
  /**
   * An email address, or a username. Named `email` because every client
   * already sends it under that name; accounts staff open are handed a
   * username as often as an address.
   */
  email: z.string().trim().toLowerCase().min(1, 'Email or username is required').max(254),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100).optional(),
  lastName: z.string().trim().min(1, 'Last name is required').max(100).optional(),
  phone: z.string().trim().max(20).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('ایمیل معتبر نیست'),
});

export const resetPasswordSchema = z.object({
  // Not `.uuid()` or a length check: the token format is ours to change, and a
  // shape rule here would be a second place to keep in step for no benefit.
  token: z.string().trim().min(1, 'پیوند نامعتبر است'),
  password: passwordSchema,
});

/** Six digits from an app, or a grouped recovery code. Both are short. */
const mfaCode = z.string().trim().min(6).max(20);

export const mfaCodeSchema = z.object({ code: mfaCode });

/** Closing one's own account: the password always, the second factor when it is on. */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required').max(200),
  code: mfaCode.optional(),
});

const setupToken = z.string().trim().min(1).max(200);
export const mfaSetupBeginSchema = z.object({ setupToken });
export const mfaSetupConfirmSchema = z.object({ setupToken, code: mfaCode });

export const mfaVerifySchema = z.object({
  challengeToken: z.string().trim().min(1),
  code: mfaCode,
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, 'پیوند نامعتبر است'),
});
