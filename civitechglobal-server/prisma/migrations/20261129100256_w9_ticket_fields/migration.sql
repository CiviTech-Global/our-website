-- CreateEnum
CREATE TYPE "TicketCategory" AS ENUM ('GENERAL', 'SUPPORT', 'SALES', 'BILLING', 'ABUSE');

-- AlterTable
ALTER TABLE "contact_messages" ADD COLUMN     "category" "TicketCategory" NOT NULL DEFAULT 'GENERAL',
ADD COLUMN     "first_responded_at" TIMESTAMP(3),
ADD COLUMN     "sla_due_at" TIMESTAMP(3),
ADD COLUMN     "user_id" TEXT;

-- CreateIndex
CREATE INDEX "contact_messages_status_sla_due_at_idx" ON "contact_messages"("status", "sla_due_at");

-- AddForeignKey
ALTER TABLE "contact_messages" ADD CONSTRAINT "contact_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
