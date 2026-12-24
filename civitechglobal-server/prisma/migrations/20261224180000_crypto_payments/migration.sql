-- CreateEnum
CREATE TYPE "CryptoTransferStatus" AS ENUM ('WAITING', 'CONFIRMED', 'REVIEW', 'REPLACED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CryptoRecipient" AS ENUM ('PLATFORM', 'PARTNER');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "payout_iban" TEXT,
ADD COLUMN     "payout_wallets" JSONB;

-- AlterTable
ALTER TABLE "experts" ADD COLUMN     "payout_wallets" JSONB;

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "payout_wallets" JSONB;

-- AlterTable
ALTER TABLE "payment_requests" ADD COLUMN     "payee" TEXT;

-- AlterTable
ALTER TABLE "companies" ADD COLUMN     "payout_iban" TEXT,
ADD COLUMN     "payout_wallets" JSONB;

-- CreateTable
CREATE TABLE "crypto_transfers" (
    "id" TEXT NOT NULL,
    "intent_id" TEXT NOT NULL,
    "recipient" "CryptoRecipient" NOT NULL,
    "recipient_name" TEXT,
    "coin" TEXT NOT NULL,
    "network" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "amount_units" TEXT NOT NULL,
    "amount_irt" BIGINT NOT NULL,
    "rate_irt" BIGINT NOT NULL,
    "status" "CryptoTransferStatus" NOT NULL DEFAULT 'WAITING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "claimed_tx_id" TEXT,
    "tx_id" TEXT,
    "received_units" TEXT,
    "received_at" TIMESTAMP(3),
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crypto_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "crypto_transfers_intent_id_idx" ON "crypto_transfers"("intent_id");

-- CreateIndex
CREATE INDEX "crypto_transfers_status_created_at_idx" ON "crypto_transfers"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "crypto_transfers_coin_address_amount_units_key" ON "crypto_transfers"("coin", "address", "amount_units");

-- CreateIndex
CREATE UNIQUE INDEX "crypto_transfers_network_tx_id_address_key" ON "crypto_transfers"("network", "tx_id", "address");

-- AddForeignKey
ALTER TABLE "crypto_transfers" ADD CONSTRAINT "crypto_transfers_intent_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "payment_intents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "crypto_transfers" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "crypto_transfers"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
