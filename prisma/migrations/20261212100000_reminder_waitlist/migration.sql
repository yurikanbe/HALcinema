-- 上映前日のリマインドと、満席の上映回の空き待ち
ALTER TYPE "user_notification_kind" ADD VALUE 'REMINDER';
ALTER TYPE "user_notification_kind" ADD VALUE 'WAITLIST';

ALTER TABLE "bookings" ADD COLUMN "reminder_notified_at" TIMESTAMP(3),
ADD COLUMN "reminder_mailed_at" TIMESTAMP(3);

CREATE TABLE "screening_waitlists" (
    "id" BIGSERIAL NOT NULL,
    "screening_id" BIGINT NOT NULL,
    "user_id" TEXT NOT NULL,
    "notified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "screening_waitlists_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "screening_waitlists_notified_at_screening_id_idx" ON "screening_waitlists"("notified_at", "screening_id");
CREATE UNIQUE INDEX "screening_waitlists_screening_id_user_id_key" ON "screening_waitlists"("screening_id", "user_id");

ALTER TABLE "screening_waitlists" ADD CONSTRAINT "screening_waitlists_screening_id_fkey" FOREIGN KEY ("screening_id") REFERENCES "screenings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "screening_waitlists" ADD CONSTRAINT "screening_waitlists_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
