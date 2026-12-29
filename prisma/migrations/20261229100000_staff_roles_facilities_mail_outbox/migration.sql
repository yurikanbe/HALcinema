-- CreateEnum
CREATE TYPE "facility_category" AS ENUM ('PROJECTOR', 'SOUND', 'SCREEN', 'SEATING', 'AIR_CONDITIONING', 'LIGHTING', 'SAFETY', 'ACCESSIBILITY', 'CONCESSION', 'OTHER');

-- CreateEnum
CREATE TYPE "facility_status" AS ENUM ('OPERATIONAL', 'MAINTENANCE', 'BROKEN');

-- CreateEnum
CREATE TYPE "facility_log_kind" AS ENUM ('INSPECTION', 'REPAIR', 'TROUBLE', 'OTHER');

-- CreateEnum
CREATE TYPE "mail_status" AS ENUM ('PENDING', 'SENDING', 'SENT', 'FAILED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "admin_audit_action" ADD VALUE 'ROLE_CREATE';
ALTER TYPE "admin_audit_action" ADD VALUE 'ROLE_UPDATE';
ALTER TYPE "admin_audit_action" ADD VALUE 'ROLE_DELETE';
ALTER TYPE "admin_audit_action" ADD VALUE 'FACILITY_CREATE';
ALTER TYPE "admin_audit_action" ADD VALUE 'FACILITY_UPDATE';
ALTER TYPE "admin_audit_action" ADD VALUE 'FACILITY_DELETE';
ALTER TYPE "admin_audit_action" ADD VALUE 'FACILITY_LOG';
ALTER TYPE "admin_audit_action" ADD VALUE 'MAIL_RETRY';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "staff_role_id" BIGINT;

-- CreateTable
CREATE TABLE "staff_roles" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "description" VARCHAR(200),
    "permissions" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facilities" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "category" "facility_category" NOT NULL,
    "screen_id" BIGINT,
    "location" VARCHAR(100),
    "manufacturer" VARCHAR(100),
    "model_number" VARCHAR(100),
    "status" "facility_status" NOT NULL DEFAULT 'OPERATIONAL',
    "installed_on" DATE,
    "inspection_interval_days" INTEGER,
    "last_inspected_on" DATE,
    "next_inspection_on" DATE,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "facility_maintenance_logs" (
    "id" BIGSERIAL NOT NULL,
    "facility_id" BIGINT NOT NULL,
    "kind" "facility_log_kind" NOT NULL,
    "performed_on" DATE NOT NULL,
    "status_after" "facility_status" NOT NULL,
    "summary" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "facility_maintenance_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mail_outbox" (
    "id" BIGSERIAL NOT NULL,
    "to_address" VARCHAR(255) NOT NULL,
    "subject" VARCHAR(255) NOT NULL,
    "text_body" TEXT NOT NULL,
    "html_body" TEXT,
    "category" VARCHAR(30) NOT NULL,
    "ref_id" VARCHAR(40),
    "status" "mail_status" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(3),
    "sent_at" TIMESTAMPTZ(3),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_roles_name_key" ON "staff_roles"("name");

-- CreateIndex
CREATE INDEX "facilities_screen_id_idx" ON "facilities"("screen_id");

-- CreateIndex
CREATE INDEX "facilities_status_idx" ON "facilities"("status");

-- CreateIndex
CREATE INDEX "facilities_next_inspection_on_idx" ON "facilities"("next_inspection_on");

-- CreateIndex
CREATE INDEX "facility_maintenance_logs_facility_id_performed_on_idx" ON "facility_maintenance_logs"("facility_id", "performed_on");

-- CreateIndex
CREATE INDEX "mail_outbox_status_next_attempt_at_idx" ON "mail_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "mail_outbox_category_ref_id_idx" ON "mail_outbox"("category", "ref_id");

-- CreateIndex
CREATE INDEX "mail_outbox_sent_at_idx" ON "mail_outbox"("sent_at");

-- CreateIndex
CREATE INDEX "users_staff_role_id_idx" ON "users"("staff_role_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_staff_role_id_fkey" FOREIGN KEY ("staff_role_id") REFERENCES "staff_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facilities" ADD CONSTRAINT "facilities_screen_id_fkey" FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_maintenance_logs" ADD CONSTRAINT "facility_maintenance_logs_facility_id_fkey" FOREIGN KEY ("facility_id") REFERENCES "facilities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "facility_maintenance_logs" ADD CONSTRAINT "facility_maintenance_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- 今までの運営スタッフと同じことができるロールを作り、既存の運営スタッフに割り当てる
INSERT INTO "staff_roles" ("name", "description", "permissions", "updated_at")
VALUES (
  '標準スタッフ',
  '映画・人物・上映スケジュール・お知らせ・館内フードの管理と、設備の点検の記録ができます。',
  ARRAY['movies.view', 'movies.edit', 'people.manage', 'schedules.view', 'schedules.edit', 'announcements.manage', 'siteNews.manage', 'concessions.manage', 'facilities.view', 'facilities.inspect'],
  CURRENT_TIMESTAMP
);

UPDATE "users" SET "staff_role_id" = (SELECT "id" FROM "staff_roles" WHERE "name" = '標準スタッフ')
WHERE "role" = 'STAFF' AND "staff_role_id" IS NULL;
