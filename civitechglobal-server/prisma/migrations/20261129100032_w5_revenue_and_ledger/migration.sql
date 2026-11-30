-- CreateEnum
CREATE TYPE "RevenueStream" AS ENUM ('BUSINESS_PLAN', 'USER_PLAN', 'MARKETPLACE_COMMISSION', 'CONSULTATION_COMMISSION', 'FREELANCE_FEE', 'BOOST', 'INSURANCE_COMMISSION', 'SOFTWARE');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "LedgerDirection" AS ENUM ('DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "revenue_entries" (
    "id" TEXT NOT NULL,
    "stream" "RevenueStream" NOT NULL,
    "amount" BIGINT NOT NULL,
    "business_id" TEXT,
    "user_id" TEXT,
    "source" TEXT,
    "description" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revenue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_transactions" (
    "id" TEXT NOT NULL,
    "memo" TEXT,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "revenue_entries_stream_occurred_at_idx" ON "revenue_entries"("stream", "occurred_at");

-- CreateIndex
CREATE INDEX "revenue_entries_business_id_idx" ON "revenue_entries"("business_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_code_key" ON "ledger_accounts"("code");

-- CreateIndex
CREATE INDEX "ledger_entries_account_id_idx" ON "ledger_entries"("account_id");

-- CreateIndex
CREATE INDEX "ledger_entries_transaction_id_idx" ON "ledger_entries"("transaction_id");

-- AddForeignKey
ALTER TABLE "revenue_entries" ADD CONSTRAINT "revenue_entries_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revenue_entries" ADD CONSTRAINT "revenue_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revenue_entries" ADD CONSTRAINT "revenue_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transactions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "revenue_entries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "revenue_entries"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "ledger_accounts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "ledger_accounts"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "ledger_transactions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "ledger_transactions"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "ledger_entries" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "ledger_entries"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
