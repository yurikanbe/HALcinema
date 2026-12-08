-- 映画情報管理システム（フェーズ1：ログイン・ダッシュボード・映画・人物）

-- 運営スタッフ権限
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'STAFF';

-- 年齢区分
CREATE TYPE "age_rating" AS ENUM ('G', 'PG12', 'R15', 'R18');

-- 管理画面ログインのロック制御
ALTER TABLE "users"
  ADD COLUMN "failed_login_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "locked_until" TIMESTAMP(3),
  ADD COLUMN "last_login_at" TIMESTAMP(3);

-- パスワード再設定トークン
CREATE TABLE "password_reset_tokens" (
  "id" BIGSERIAL NOT NULL,
  "user_id" TEXT NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "used_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 映画：複数ジャンル・年齢区分・予告編URL・更新日時
ALTER TABLE "movies"
  ADD COLUMN "genres" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "age_rating" "age_rating" NOT NULL DEFAULT 'G',
  ADD COLUMN "trailer_url" VARCHAR(255),
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "movies" SET "genres" = ARRAY["genre"] WHERE "genre" IS NOT NULL;

-- 人物：ふりがな・紹介文・更新日時
ALTER TABLE "creators"
  ADD COLUMN "name_kana" VARCHAR(50),
  ADD COLUMN "profile" VARCHAR(500),
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- ─────────────────────────────────────────
-- 残りの画面（上映・スクリーン・会員・お知らせ・料金・アカウント）用
-- ─────────────────────────────────────────

CREATE TYPE "account_status" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "screen_status" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "announcement_target" AS ENUM ('ALL_MEMBERS', 'CREATOR_FANS', 'MOVIE_BOOKERS');
CREATE TYPE "announcement_status" AS ENUM ('DRAFT', 'SCHEDULED', 'SENT');

-- 会員・運営アカウントの利用停止
ALTER TABLE "users"
  ADD COLUMN "status" "account_status" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "suspended_reason" VARCHAR(200),
  ADD COLUMN "suspended_at" TIMESTAMP(3);

-- スクリーンの状態
ALTER TABLE "screens" ADD COLUMN "status" "screen_status" NOT NULL DEFAULT 'ACTIVE';

-- 上映の中止日時
ALTER TABLE "screenings" ADD COLUMN "cancelled_at" TIMESTAMP(3);

-- 視点プレビュー
CREATE TABLE "screen_preview_areas" (
  "id" BIGSERIAL NOT NULL,
  "screen_id" BIGINT NOT NULL,
  "name" VARCHAR(10) NOT NULL,
  "image_url" VARCHAR(500) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "screen_preview_areas_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "screen_preview_areas_screen_id_sort_order_idx" ON "screen_preview_areas"("screen_id", "sort_order");
ALTER TABLE "screen_preview_areas" ADD CONSTRAINT "screen_preview_areas_screen_id_fkey"
  FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 会員向けのお知らせ
CREATE TABLE "member_announcements" (
  "id" BIGSERIAL NOT NULL,
  "title" VARCHAR(50) NOT NULL,
  "body" VARCHAR(1000) NOT NULL,
  "related_movie_id" BIGINT,
  "target" "announcement_target" NOT NULL,
  "target_creator_id" BIGINT,
  "target_movie_id" BIGINT,
  "send_in_app" BOOLEAN NOT NULL DEFAULT true,
  "send_email" BOOLEAN NOT NULL DEFAULT true,
  "status" "announcement_status" NOT NULL DEFAULT 'DRAFT',
  "scheduled_at" TIMESTAMP(3),
  "sent_at" TIMESTAMP(3),
  "recipient_count" INTEGER,
  "created_by_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "member_announcements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "member_announcements_status_scheduled_at_idx" ON "member_announcements"("status", "scheduled_at");
ALTER TABLE "member_announcements" ADD CONSTRAINT "member_announcements_related_movie_id_fkey"
  FOREIGN KEY ("related_movie_id") REFERENCES "movies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "member_announcements" ADD CONSTRAINT "member_announcements_target_creator_id_fkey"
  FOREIGN KEY ("target_creator_id") REFERENCES "creators"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "member_announcements" ADD CONSTRAINT "member_announcements_target_movie_id_fkey"
  FOREIGN KEY ("target_movie_id") REFERENCES "movies"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "member_announcements" ADD CONSTRAINT "member_announcements_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 配信したお知らせとアプリ内通知のひも付け
ALTER TABLE "user_notifications" ADD COLUMN "announcement_id" BIGINT;
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_announcement_id_fkey"
  FOREIGN KEY ("announcement_id") REFERENCES "member_announcements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 料金設定（1行）
CREATE TABLE "price_settings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "starry_base_price" INTEGER NOT NULL DEFAULT 1800,
  "abyss_base_price" INTEGER NOT NULL DEFAULT 1800,
  "cyber_base_price" INTEGER NOT NULL DEFAULT 1800,
  "seat_move_fee" INTEGER NOT NULL DEFAULT 100,
  "seat_move_cashback" INTEGER NOT NULL DEFAULT 100,
  "updated_by_id" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "price_settings_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "price_settings" ADD CONSTRAINT "price_settings_updated_by_id_fkey"
  FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
INSERT INTO "price_settings" ("id") VALUES (1) ON CONFLICT DO NOTHING;
