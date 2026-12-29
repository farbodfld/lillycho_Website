-- A category can be hidden, with everything in it, instead of being deleted.
ALTER TABLE "category" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

-- The menu now follows the order set in the panel, so the order becomes the one
-- the menu already had: chocolates, crystals, courses.
UPDATE "category" SET "sortOrder" = 0 WHERE "slug" = 'chocolates';
UPDATE "category" SET "sortOrder" = 1 WHERE "slug" = 'crystals';
UPDATE "category" SET "sortOrder" = 2 WHERE "slug" = 'courses';
