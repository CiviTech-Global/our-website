-- CreateEnum
CREATE TYPE "ShowcaseProjectKind" AS ENUM ('CLIENT', 'PRODUCT', 'SAMPLE');

-- AlterTable
ALTER TABLE "showcase_projects" ADD COLUMN     "challenge" TEXT,
ADD COLUMN     "kind" "ShowcaseProjectKind",
ADD COLUMN     "outcome" TEXT;
