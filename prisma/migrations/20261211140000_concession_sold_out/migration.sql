-- 館内フードの売り切れ
ALTER TABLE "concession_products" ADD COLUMN "sold_out_at" TIMESTAMP(3);
