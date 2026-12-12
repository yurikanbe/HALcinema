-- 上映スケジュールの自動編成（上映するシアターと上映終了日）
ALTER TABLE "movies"
  ADD COLUMN "screening_end_date" DATE,
  ADD COLUMN "theater_types" TEXT[] DEFAULT ARRAY[]::TEXT[];
