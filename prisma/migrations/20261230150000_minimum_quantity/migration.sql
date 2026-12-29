-- How many of a product an order needs, at least.
ALTER TABLE "product" ADD COLUMN "minQuantity" INTEGER NOT NULL DEFAULT 1;

-- The shop's own text for both popsicles says at least three.
UPDATE "product" SET "minQuantity" = 3 WHERE "slug" IN ('chocolate-popsicle-large', 'chocolate-popsicle-small');
