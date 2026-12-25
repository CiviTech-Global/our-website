-- AlterEnum
ALTER TYPE "RevenueStream" ADD VALUE 'TRAINING';

-- CreateEnum
CREATE TYPE "ProgramKind" AS ENUM ('COURSE', 'INTERNSHIP', 'PROJECT', 'WORKSHOP', 'OTHER');

-- CreateEnum
CREATE TYPE "ProgramFormat" AS ENUM ('ONLINE', 'IN_PERSON', 'HYBRID');

-- CreateEnum
CREATE TYPE "ProgramStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ProgramEnrollmentStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "mfa_required" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "payment_requests" ADD COLUMN     "allow_uploads" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "customer_name" TEXT,
ADD COLUMN     "customer_phone" TEXT,
ADD COLUMN     "expires_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "payment_request_files" (
    "id" TEXT NOT NULL,
    "payment_request_id" TEXT NOT NULL,
    "from_customer" BOOLEAN NOT NULL,
    "original_name" TEXT NOT NULL,
    "stored_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_request_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "ProgramKind" NOT NULL,
    "format" "ProgramFormat" NOT NULL DEFAULT 'ONLINE',
    "status" "ProgramStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT,
    "instructor" TEXT,
    "location" TEXT,
    "schedule" TEXT,
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "registration_closes_at" TIMESTAMP(3),
    "price" BIGINT NOT NULL DEFAULT 0,
    "capacity" INTEGER,
    "cover_stored_name" TEXT,
    "cover_original_name" TEXT,
    "cover_mime_type" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_enrollments" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "ProgramEnrollmentStatus" NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "note" TEXT,
    "price" BIGINT NOT NULL,
    "payment_request_id" TEXT,
    "confirmed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "program_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_request_files_stored_name_key" ON "payment_request_files"("stored_name");

-- CreateIndex
CREATE INDEX "payment_request_files_payment_request_id_idx" ON "payment_request_files"("payment_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "programs_slug_key" ON "programs"("slug");

-- CreateIndex
CREATE INDEX "programs_status_starts_at_idx" ON "programs"("status", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "program_enrollments_payment_request_id_key" ON "program_enrollments"("payment_request_id");

-- CreateIndex
CREATE INDEX "program_enrollments_user_id_idx" ON "program_enrollments"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "program_enrollments_program_id_user_id_key" ON "program_enrollments"("program_id", "user_id");

-- AddForeignKey
ALTER TABLE "payment_request_files" ADD CONSTRAINT "payment_request_files_payment_request_id_fkey" FOREIGN KEY ("payment_request_id") REFERENCES "payment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_enrollments" ADD CONSTRAINT "program_enrollments_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_enrollments" ADD CONSTRAINT "program_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_enrollments" ADD CONSTRAINT "program_enrollments_payment_request_id_fkey" FOREIGN KEY ("payment_request_id") REFERENCES "payment_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Row-level security, same policy as every other application table; see
-- rls-invariant.test.ts.

ALTER TABLE "payment_request_files" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "payment_request_files"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "programs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "programs"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);

ALTER TABLE "program_enrollments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY app_full_access ON "program_enrollments"
  FOR ALL TO civitech_app USING (true) WITH CHECK (true);
