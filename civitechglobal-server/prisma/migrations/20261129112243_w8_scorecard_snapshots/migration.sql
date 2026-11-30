-- CreateTable
CREATE TABLE "scorecard_snapshots" (
    "id" TEXT NOT NULL,
    "week_start" TIMESTAMP(3) NOT NULL,
    "numbers" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scorecard_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "scorecard_snapshots_week_start_key" ON "scorecard_snapshots"("week_start");

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "scorecard_snapshots" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "scorecard_snapshots"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
