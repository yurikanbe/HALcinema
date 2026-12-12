-- 管理画面の操作履歴
CREATE TYPE "admin_audit_action" AS ENUM ('SCREENING_CREATE', 'SCREENING_UPDATE', 'SCREENING_CANCEL', 'SCHEDULE_AUTO_FILL', 'SCHEDULE_BOARD_SAVE', 'SCHEDULE_DAY_COPY');

CREATE TABLE "admin_audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "actor_id" TEXT,
    "actor_name" VARCHAR(100) NOT NULL,
    "action" "admin_audit_action" NOT NULL,
    "target_type" VARCHAR(30) NOT NULL,
    "target_id" VARCHAR(40),
    "summary" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");
CREATE INDEX "admin_audit_logs_action_created_at_idx" ON "admin_audit_logs"("action", "created_at");

ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
