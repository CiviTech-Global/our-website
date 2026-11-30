import { describe, expect, it } from 'vitest';
import { normalizeOrgName, planBackfill } from './business-backfill.service.js';

/**
 * The matching rules behind the backfill report.
 *
 * Pure functions, so no database: what is being pinned is the promise the
 * report makes — an exact normalised match links, a shared name never does,
 * and nothing fuzzier than that ever touches a row.
 */

describe('normalizeOrgName', () => {
  it('ignores case and repeated whitespace', () => {
    expect(normalizeOrgName('  Rayan   Tech ')).toBe(normalizeOrgName('rayan tech'));
  });

  it('unifies the Arabic and Persian kaf/yeh', () => {
    expect(normalizeOrgName('شركت')).toBe(normalizeOrgName('شرکت'));
    expect(normalizeOrgName('علي')).toBe(normalizeOrgName('علی'));
  });
});

describe('planBackfill', () => {
  const businesses = [
    { id: 'b1', name: 'Rayan Tech' },
    { id: 'b2', name: 'فروشگاه مرکزی' },
    { id: 'b3', name: 'Duplicate' },
    { id: 'b4', name: ' duplicate ' },
  ];

  it('links an exact normalised match', () => {
    const plan = planBackfill(
      [{ module: 'jobPost', id: 'j1', label: 'J1', orgName: ' rayan  TECH ' }],
      businesses
    );

    expect(plan.matches).toEqual([
      expect.objectContaining({ id: 'j1', businessId: 'b1', businessName: 'Rayan Tech' }),
    ]);
    expect(plan.ambiguous).toEqual([]);
    expect(plan.unmatched).toEqual([]);
  });

  it('never links a name two businesses share', () => {
    const plan = planBackfill(
      [{ module: 'company', id: 'c1', label: 'c1', orgName: 'Duplicate' }],
      businesses
    );

    expect(plan.matches).toEqual([]);
    expect(plan.ambiguous).toEqual([
      expect.objectContaining({ id: 'c1', businessIds: ['b3', 'b4'] }),
    ]);
  });

  it('reports what matched nothing rather than guessing', () => {
    const plan = planBackfill(
      [{ module: 'insuranceRequest', id: 'i1', label: 'T1', orgName: 'Rayan Tech Solutions' }],
      businesses
    );

    expect(plan.matches).toEqual([]);
    expect(plan.unmatched).toHaveLength(1);
  });
});
