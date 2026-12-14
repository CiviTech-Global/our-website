-- Verification that suggests the easiest document: more document kinds, and
-- where the person lives, which decides the identity number and phone accepted.

ALTER TYPE "VerificationDocumentKind" ADD VALUE 'DRIVING_LICENCE';
ALTER TYPE "VerificationDocumentKind" ADD VALUE 'BIRTH_CERTIFICATE';
ALTER TYPE "VerificationDocumentKind" ADD VALUE 'NATIONAL_ID_RECEIPT';
ALTER TYPE "VerificationDocumentKind" ADD VALUE 'RESIDENCE_PERMIT';

CREATE TYPE "VerificationResidency" AS ENUM ('IR_CITIZEN', 'IR_RESIDENT', 'ABROAD');

ALTER TABLE "user_verifications" ADD COLUMN "residency" "VerificationResidency" NOT NULL DEFAULT 'IR_CITIZEN';
