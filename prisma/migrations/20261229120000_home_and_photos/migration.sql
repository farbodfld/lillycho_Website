-- Best sellers and gifts by occasion on the home page, both chosen in the panel.
ALTER TABLE "product" ADD COLUMN "bestSellerRank" INTEGER;

CREATE TABLE "occasion" (
    "id" TEXT NOT NULL,
    "nameFa" TEXT NOT NULL,
    "lineFa" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "productId" TEXT NOT NULL,

    CONSTRAINT "occasion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "occasion_nameFa_key" ON "occasion"("nameFa");
CREATE INDEX "occasion_productId_idx" ON "occasion"("productId");

ALTER TABLE "occasion" ADD CONSTRAINT "occasion_productId_fkey" FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A photo keeps its original and may have a copy prepared for a coloured tile.
ALTER TABLE "product_image" ADD COLUMN "tileUrl" TEXT;
ALTER TABLE "product_image" ADD COLUMN "useOriginal" BOOLEAN NOT NULL DEFAULT false;

-- The imported photos have their copies beside them in public/products, except
-- for two that are shown as they are.
UPDATE "product_image"
SET "tileUrl" = regexp_replace("url", '\.\w+$', '-tile.webp')
WHERE "url" LIKE '/products/%'
  AND "url" NOT IN ('/products/rainbow-crystal-pack/01.webp', '/products/edible-crystal-course/01.webp');

-- The accent is now the colour of the tile, so neighbours should differ.
UPDATE "product" SET "accent" = 'grape' WHERE "slug" = 'chocolate-bear' AND "accent" = 'caramel';
UPDATE "product" SET "accent" = 'rose' WHERE "slug" = 'chocolate-heart' AND "accent" = 'ruby';
UPDATE "product" SET "accent" = 'teal' WHERE "slug" = 'mini-tablet-box' AND "accent" = 'cocoa';
UPDATE "product" SET "accent" = 'grape' WHERE "slug" = 'bonbon-box' AND "accent" = 'berry';
UPDATE "product" SET "accent" = 'caramel' WHERE "slug" = 'caramel-pretzel' AND "accent" = 'amber';
UPDATE "product" SET "accent" = 'indigo' WHERE "slug" = 'crystal-cola' AND "accent" = 'cocoa';

-- As on every other table: only the server, which owns the tables, reads them.
ALTER TABLE "occasion" ENABLE ROW LEVEL SECURITY;
