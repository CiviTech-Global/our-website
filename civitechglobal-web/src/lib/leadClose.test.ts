import { describe, expect, it } from 'vitest';
import { buildStatusPayload, moneyDigits } from './leadClose';

/**
 * The WON form's rules, tested where they live: pure, without the page. The
 * server refuses the same things; these tests are about the desk being told
 * before the round trip.
 */

const EMPTY = { premium: '', commission: '', policyExpiresAt: '' };

describe('moneyDigits', () => {
  it('keeps digits, drops separators, folds Persian digits', () => {
    expect(moneyDigits('12,500,000')).toBe('12500000');
    expect(moneyDigits('۱۲٬۵۰۰')).toBe('12500');
  });

  it('refuses empty and zero — the server wants more than nothing', () => {
    expect(moneyDigits('')).toBeNull();
    expect(moneyDigits('abc')).toBeNull();
    expect(moneyDigits('0')).toBeNull();
  });
});

describe('buildStatusPayload', () => {
  it('passes the money-free statuses straight through', () => {
    for (const status of ['NEW', 'CONTACTED', 'COMPLETED', 'LOST'] as const) {
      const result = buildStatusPayload(status, { ...EMPTY, premium: '999' }, false);
      expect(result).toEqual({ ok: true, input: { status } });
    }
  });

  it('lets QUOTED go without a premium, and carries one when given', () => {
    expect(buildStatusPayload('QUOTED', EMPTY, false)).toEqual({ ok: true, input: { status: 'QUOTED' } });

    const withPremium = buildStatusPayload('QUOTED', { ...EMPTY, premium: '45,000,000' }, false);
    expect(withPremium).toEqual({ ok: true, input: { status: 'QUOTED', premiumAmount: '45000000' } });
  });

  it('refuses WON with no premium anywhere', () => {
    const result = buildStatusPayload('WON', { ...EMPTY, commission: '1,000,000' }, false);
    expect(result).toEqual({ ok: false, error: 'premiumRequired' });
  });

  it('refuses WON with no commission', () => {
    const result = buildStatusPayload('WON', { ...EMPTY, premium: '45,000,000' }, false);
    expect(result).toEqual({ ok: false, error: 'commissionRequired' });
  });

  it('lets WON reuse the premium a QUOTED already recorded', () => {
    const result = buildStatusPayload('WON', { ...EMPTY, commission: '2,000,000' }, true);
    expect(result).toEqual({ ok: true, input: { status: 'WON', commissionAmount: '2000000' } });
  });

  it('accepts a complete WON and turns the expiry into an instant', () => {
    const result = buildStatusPayload(
      'WON',
      { premium: '۴۵٬۰۰۰٬۰۰۰', commission: '2,000,000', policyExpiresAt: '2027-03-21T00:00' },
      false,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.input.premiumAmount).toBe('45000000');
    expect(result.input.commissionAmount).toBe('2000000');
    expect(result.input.policyExpiresAt).toBe(new Date('2027-03-21T00:00').toISOString());
  });

  it('refuses a non-numeric amount rather than sending it', () => {
    const result = buildStatusPayload('WON', { ...EMPTY, premium: 'abc', commission: '1' }, false);
    expect(result).toEqual({ ok: false, error: 'amountInvalid' });
  });
});
