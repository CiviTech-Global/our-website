-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LeadStatus" ADD VALUE 'QUOTED';
ALTER TYPE "LeadStatus" ADD VALUE 'WON';
ALTER TYPE "LeadStatus" ADD VALUE 'LOST';

-- AlterTable
ALTER TABLE "insurance_requests" ADD COLUMN     "commission_amount" BIGINT,
ADD COLUMN     "policy_expires_at" TIMESTAMP(3),
ADD COLUMN     "premium_amount" BIGINT,
ADD COLUMN     "renewal_reminders_sent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "status_changed_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "insurance_requests_status_policy_expires_at_idx" ON "insurance_requests"("status", "policy_expires_at");
