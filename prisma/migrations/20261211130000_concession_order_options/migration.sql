-- 注文明細に選んだ味やドリンクを残す
ALTER TABLE "concession_order_items" ADD COLUMN "option_label" VARCHAR(300);
