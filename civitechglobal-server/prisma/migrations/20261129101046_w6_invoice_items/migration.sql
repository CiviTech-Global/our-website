-- AlterTable
ALTER TABLE "payment_requests" ADD COLUMN     "revenue_stream" "RevenueStream",
ADD COLUMN     "vat_amount" BIGINT;

-- CreateTable
CREATE TABLE "payment_request_items" (
    "id" TEXT NOT NULL,
    "payment_request_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unit_amount" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_request_items_payment_request_id_idx" ON "payment_request_items"("payment_request_id");

-- AddForeignKey
ALTER TABLE "payment_request_items" ADD CONSTRAINT "payment_request_items_payment_request_id_fkey" FOREIGN KEY ("payment_request_id") REFERENCES "payment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "payment_request_items" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "payment_request_items"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
