-- Product facts. Null or empty means unknown.
ALTER TABLE "product"
  ADD COLUMN "occasionsFa" TEXT[],
  ADD COLUMN "tasteFa" TEXT,
  ADD COLUMN "typeFa" TEXT,
  ADD COLUMN "weightGrams" INTEGER,
  ADD COLUMN "ingredientsFa" TEXT,
  ADD COLUMN "allergensFa" TEXT,
  ADD COLUMN "storageFa" TEXT;

-- Orders: secret link, expiry, a flag for the admin. Existing orders get a
-- random token and no expiry, so none of them is cancelled by this change.
ALTER TABLE "order"
  ADD COLUMN "accessToken" TEXT,
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "expiredAt" TIMESTAMP(3),
  ADD COLUMN "attentionNote" TEXT;
UPDATE "order" SET "accessToken" = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
ALTER TABLE "order" ALTER COLUMN "accessToken" SET NOT NULL;

ALTER TABLE "payment" ADD COLUMN "unverifiedSince" TIMESTAMP(3);

CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "action_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "action_limit_pkey" PRIMARY KEY ("key")
);

-- Indexes: the order list, the expiry sweep, and foreign keys that had none.
DROP INDEX "order_status_idx";
CREATE INDEX "order_status_createdAt_idx" ON "order"("status", "createdAt");
CREATE INDEX "order_status_expiresAt_idx" ON "order"("status", "expiresAt");
CREATE UNIQUE INDEX "order_accessToken_key" ON "order"("accessToken");
CREATE INDEX "order_couponId_idx" ON "order"("couponId");
CREATE INDEX "order_shippingMethodId_idx" ON "order"("shippingMethodId");
CREATE INDEX "order_item_variantId_idx" ON "order_item"("variantId");
CREATE INDEX "cart_item_variantId_idx" ON "cart_item"("variantId");
CREATE INDEX "payment_reviewedById_idx" ON "payment"("reviewedById");
CREATE INDEX "custom_order_request_userId_idx" ON "custom_order_request"("userId");
CREATE INDEX "stock_alert_userId_idx" ON "stock_alert"("userId");
CREATE INDEX "digital_grant_productId_idx" ON "digital_grant"("productId");
CREATE INDEX "digital_grant_grantedById_idx" ON "digital_grant"("grantedById");
CREATE INDEX "audit_log_createdAt_idx" ON "audit_log"("createdAt");
CREATE INDEX "audit_log_entityId_idx" ON "audit_log"("entityId");
CREATE INDEX "action_limit_resetAt_idx" ON "action_limit"("resetAt");

-- Rules the database keeps whatever the code does.
ALTER TABLE "product_variant"
  ADD CONSTRAINT "product_variant_price_check" CHECK ("priceToman" >= 0),
  ADD CONSTRAINT "product_variant_stock_check" CHECK ("stock" >= 0);
ALTER TABLE "product" ADD CONSTRAINT "product_weight_check" CHECK ("weightGrams" > 0);
ALTER TABLE "cart_item" ADD CONSTRAINT "cart_item_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "order_item"
  ADD CONSTRAINT "order_item_quantity_check" CHECK ("quantity" > 0),
  ADD CONSTRAINT "order_item_price_check" CHECK ("unitPriceToman" >= 0 AND "lineTotalToman" >= 0);
ALTER TABLE "order"
  ADD CONSTRAINT "order_amounts_check"
  CHECK ("subtotalToman" >= 0 AND "discountToman" >= 0 AND "shippingToman" >= 0 AND "totalToman" >= 0);
ALTER TABLE "payment" ADD CONSTRAINT "payment_amount_check" CHECK ("amountToman" >= 0);
ALTER TABLE "coupon"
  ADD CONSTRAINT "coupon_value_check" CHECK ("value" > 0 AND ("type" <> 'PERCENT' OR "value" <= 100)),
  ADD CONSTRAINT "coupon_uses_check" CHECK ("usedCount" >= 0 AND "maxUses" >= 0);
ALTER TABLE "shipping_method"
  ADD CONSTRAINT "shipping_method_cost_check" CHECK ("costToman" >= 0 AND "freeOverToman" >= 0);
ALTER TABLE "custom_order_request" ADD CONSTRAINT "custom_order_request_quote_check" CHECK ("quoteToman" >= 0);

-- Supabase publishes the public schema through its Data API. Row Level Security
-- with no policies means that API returns nothing. The site is unaffected: it
-- connects as the owner of the tables, whom RLS does not restrict.
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = current_schema() LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', current_schema(), t.tablename);
  END LOOP;
END $$;
