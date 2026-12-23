export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  role: UserRole;
  permissions: string[];
  /** Whether the address has been confirmed by following an emailed link. */
  emailVerified?: boolean;
  /** A person, or a registered company acting through this account. */
  accountKind?: 'INDIVIDUAL' | 'COMPANY';
}

export interface AuthResponse {
  user: AuthUser;
  accessToken: string;
}

/**
 * What POST /auth/login returns when the account has a second factor.
 *
 * No session is issued at this point, and no refresh cookie is set — a
 * half-finished sign-in must leave nothing behind that could be used.
 */
export interface MfaChallenge {
  mfaRequired: true;
  challengeToken: string;
}

/** The password was right, but staff require a second factor and none is set up. */
export interface MfaSetupNeeded {
  mfaSetupRequired: true;
  setupToken: string;
}

export type LoginResult = { user: AuthUser } | MfaChallenge | MfaSetupNeeded;

export function isMfaChallenge(result: LoginResult): result is MfaChallenge {
  return 'mfaRequired' in result;
}

export function needsMfaSetup(result: LoginResult): result is MfaSetupNeeded {
  return 'mfaSetupRequired' in result;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  accountKind?: 'INDIVIDUAL' | 'COMPANY';
  companyName?: string;
  companyNationalId?: string;
}

export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
}
