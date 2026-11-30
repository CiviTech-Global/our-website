import type { UpdateRequestStatusInput } from '@/api/requests';
import type { LeadStatus } from '@/types/requests';

/**
 * Building the status-change payload for the insurance pipeline's money
 * statuses (QUOTED / WON / LOST).
 *
 * The rules mirror the server's: WON without money recorded is a close-rate
 * report that lies, so a WON needs the premium and the commission — sent now,
 * or already on the row from an earlier QUOTED. QUOTED may carry a premium;
 * LOST carries nothing. The server remains the authority; validating here
 * means the desk is told before the round trip, not by a 400 after it.
 *
 * Pure, so the rule is testable without rendering the page.
 */

export interface CloseFormValues {
  /** Digits, possibly with separators or Persian digits; Toman as typed. */
  premium: string;
  commission: string;
  /** datetime-local value, or ''. */
  policyExpiresAt: string;
}

export type CloseFormError = 'premiumRequired' | 'commissionRequired' | 'amountInvalid';

export type ClosePayload =
  | { ok: true; input: UpdateRequestStatusInput }
  | { ok: false; error: CloseFormError };

/** Digits only, Persian digits folded to Latin; null when nothing usable. */
export function moneyDigits(value: string): string | null {
  const latin = value.replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  const digits = latin.replace(/[^0-9]/g, '');
  if (!digits) return null;
  // "0" is not a price; the server's schema refuses non-positive amounts.
  return BigInt(digits) > 0n ? digits : null;
}

/**
 * @param hasPremiumAlready the row already carries a premium from QUOTED, so
 *   a WON may leave the premium field empty.
 */
export function buildStatusPayload(
  status: LeadStatus,
  values: CloseFormValues,
  hasPremiumAlready: boolean,
): ClosePayload {
  const input: UpdateRequestStatusInput = { status };

  if (status !== 'QUOTED' && status !== 'WON') return { ok: true, input };

  const premium = values.premium.trim();
  const commission = values.commission.trim();

  if (status === 'QUOTED') {
    if (premium) {
      const digits = moneyDigits(premium);
      if (!digits) return { ok: false, error: 'amountInvalid' };
      input.premiumAmount = digits;
    }
    return { ok: true, input };
  }

  // WON: premium and commission must exist — typed now, or already on the row.
  if (!premium && !hasPremiumAlready) return { ok: false, error: 'premiumRequired' };
  if (premium) {
    const digits = moneyDigits(premium);
    if (!digits) return { ok: false, error: 'amountInvalid' };
    input.premiumAmount = digits;
  }
  if (!commission) return { ok: false, error: 'commissionRequired' };
  const commissionDigits = moneyDigits(commission);
  if (!commissionDigits) return { ok: false, error: 'amountInvalid' };
  input.commissionAmount = commissionDigits;

  if (values.policyExpiresAt) {
    // The control has no timezone; it reads local wall-clock time, and the API
    // takes an instant — the same shift the callback field makes.
    input.policyExpiresAt = new Date(values.policyExpiresAt).toISOString();
  }
  return { ok: true, input };
}
