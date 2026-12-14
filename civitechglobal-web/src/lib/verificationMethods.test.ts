import { describe, expect, it } from 'vitest';
import { SITUATIONS, documentsComplete, methodFor } from './verificationMethods';

describe('methodFor', () => {
  it('suggests a document that completes the check on its own, for every situation', () => {
    for (const situation of SITUATIONS) {
      const method = methodFor(situation, 'INDIVIDUAL');
      expect(documentsComplete('INDIVIDUAL', method.recommended)).toBe(true);
      // And each alternative works alone too.
      for (const alternative of method.alternatives) {
        expect(documentsComplete('INDIVIDUAL', [alternative])).toBe(true);
      }
    }
  });

  it('adds the registration notice for a company', () => {
    const method = methodFor('citizenCard', 'COMPANY');
    expect(method.recommended).toEqual(['NATIONAL_ID_CARD', 'COMPANY_REGISTRATION']);
    expect(documentsComplete('COMPANY', method.recommended)).toBe(true);
  });

  it('sends the right residency with each situation', () => {
    expect(methodFor('citizenWaiting', 'INDIVIDUAL').residency).toBe('IR_CITIZEN');
    expect(methodFor('resident', 'INDIVIDUAL').residency).toBe('IR_RESIDENT');
    expect(methodFor('abroad', 'INDIVIDUAL').residency).toBe('ABROAD');
  });
});

describe('documentsComplete', () => {
  it('does not take a card receipt alone: it has no photograph', () => {
    expect(documentsComplete('INDIVIDUAL', ['NATIONAL_ID_RECEIPT'])).toBe(false);
  });

  it('asks a company for its registration as well', () => {
    expect(documentsComplete('COMPANY', ['PASSPORT'])).toBe(false);
  });
});
