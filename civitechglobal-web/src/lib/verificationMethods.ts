import type { AccountKind, VerificationDocumentKind, VerificationResidency } from '@/types/marketplace';

/**
 * The situations a person can be in when asked to prove who they are, and
 * the easiest document for each.
 *
 * A check that only accepts one document turns away everybody who does not
 * happen to hold it today: the citizen whose smart card is still being
 * printed, the Afghan resident with an Amayesh card, the seller who moved to
 * Hamburg. So the form asks one question, suggests what is easiest, and keeps
 * every other accepted document one click away.
 *
 * The server accepts any one photo identity document (its IDENTITY_DOCUMENTS)
 * plus, for a company, the registration notice; this list only decides what
 * to suggest first.
 */
export type Situation = 'citizenCard' | 'citizenWaiting' | 'citizenLost' | 'resident' | 'abroad';

export interface Method {
  situation: Situation;
  residency: VerificationResidency;
  /** The documents suggested, in upload order. */
  recommended: VerificationDocumentKind[];
  /** Other photo IDs that work just as well, each on its own. */
  alternatives: VerificationDocumentKind[];
}

export const SITUATIONS: Situation[] = ['citizenCard', 'citizenWaiting', 'citizenLost', 'resident', 'abroad'];

const METHODS: Record<Situation, Omit<Method, 'situation'>> = {
  citizenCard: {
    residency: 'IR_CITIZEN',
    recommended: ['NATIONAL_ID_CARD'],
    alternatives: ['DRIVING_LICENCE', 'PASSPORT'],
  },
  citizenWaiting: {
    residency: 'IR_CITIZEN',
    // The receipt has no photograph: it backs up the birth certificate.
    recommended: ['BIRTH_CERTIFICATE', 'NATIONAL_ID_RECEIPT'],
    alternatives: ['DRIVING_LICENCE', 'PASSPORT'],
  },
  citizenLost: {
    residency: 'IR_CITIZEN',
    recommended: ['DRIVING_LICENCE'],
    alternatives: ['PASSPORT', 'BIRTH_CERTIFICATE'],
  },
  resident: {
    residency: 'IR_RESIDENT',
    recommended: ['RESIDENCE_PERMIT'],
    alternatives: ['PASSPORT'],
  },
  abroad: {
    residency: 'ABROAD',
    recommended: ['PASSPORT'],
    alternatives: ['DRIVING_LICENCE'],
  },
};

/** The suggestion for a situation; a company adds its registration notice. */
export function methodFor(situation: Situation, kind: AccountKind): Method {
  const base = METHODS[situation];
  return {
    situation,
    ...base,
    recommended: kind === 'COMPANY' ? [...base.recommended, 'COMPANY_REGISTRATION'] : base.recommended,
  };
}

/** Photo identity documents, any one of which proves who somebody is. Mirrors the server. */
export const IDENTITY_DOCUMENTS: VerificationDocumentKind[] = [
  'NATIONAL_ID_CARD',
  'PASSPORT',
  'DRIVING_LICENCE',
  'BIRTH_CERTIFICATE',
  'RESIDENCE_PERMIT',
];

/** Whether the documents in hand are enough to send; mirrors the server's missingDocuments. */
export function documentsComplete(kind: AccountKind, supplied: Iterable<VerificationDocumentKind>): boolean {
  const have = new Set(supplied);
  const identity = IDENTITY_DOCUMENTS.some((document) => have.has(document));
  return identity && (kind !== 'COMPANY' || have.has('COMPANY_REGISTRATION'));
}
