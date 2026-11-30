-- CreateEnum
CREATE TYPE "BusinessEventKind" AS ENUM ('VIEW', 'CALL', 'MESSAGE', 'CLICK', 'ORDER');

-- CreateTable
CREATE TABLE "attributions" (
    "id" TEXT NOT NULL,
    "utm_source" TEXT,
    "utm_medium" TEXT,
    "utm_campaign" TEXT,
    "utm_term" TEXT,
    "utm_content" TEXT,
    "referrer" TEXT,
    "landing_path" TEXT,
    "user_id" TEXT,
    "insurance_request_id" TEXT,
    "project_request_id" TEXT,
    "consultation_request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_events" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "kind" "BusinessEventKind" NOT NULL,
    "subject_type" TEXT,
    "subject_id" TEXT,
    "actor_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attributions_insurance_request_id_key" ON "attributions"("insurance_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "attributions_project_request_id_key" ON "attributions"("project_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "attributions_consultation_request_id_key" ON "attributions"("consultation_request_id");

-- CreateIndex
CREATE INDEX "business_events_business_id_kind_created_at_idx" ON "business_events"("business_id", "kind", "created_at");

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_insurance_request_id_fkey" FOREIGN KEY ("insurance_request_id") REFERENCES "insurance_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_project_request_id_fkey" FOREIGN KEY ("project_request_id") REFERENCES "project_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attributions" ADD CONSTRAINT "attributions_consultation_request_id_fkey" FOREIGN KEY ("consultation_request_id") REFERENCES "consultation_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_events" ADD CONSTRAINT "business_events_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_events" ADD CONSTRAINT "business_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "attributions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "attributions"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "business_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "business_events"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
