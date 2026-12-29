-- AlterTable
ALTER TABLE "mail_outbox" ADD COLUMN     "expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "label" VARCHAR(100);

