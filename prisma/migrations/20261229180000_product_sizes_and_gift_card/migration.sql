-- Sizes and weights in a field of their own.
ALTER TABLE "product" ADD COLUMN "sizeFa" TEXT;

-- The text for a gift card: kept with the cart, then with the order, along with
-- what the card cost.
ALTER TABLE "cart" ADD COLUMN "giftNoteFa" TEXT;
ALTER TABLE "order" ADD COLUMN "giftNoteFa" TEXT;
ALTER TABLE "order" ADD COLUMN "giftCardToman" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "order" ADD CONSTRAINT "order_gift_card_check" CHECK ("giftCardToman" >= 0);

-- Category names, joined the way Persian writes them.
UPDATE "category" SET "nameFa" = 'شکلات‌ها' WHERE "nameFa" = 'شکلات ها';
UPDATE "category" SET "nameFa" = 'کریستال‌ها' WHERE "nameFa" = 'کریستال ها';
UPDATE "category" SET "nameFa" = 'دوره‌های آنلاین' WHERE "nameFa" = 'دوره های آنلاین';
