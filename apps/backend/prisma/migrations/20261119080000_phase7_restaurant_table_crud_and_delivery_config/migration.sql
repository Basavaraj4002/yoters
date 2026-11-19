-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN "is_delivery_enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "restaurants" ADD COLUMN "delivery_fee_paise" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "restaurant_tables" ADD COLUMN "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "restaurant_tables" ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
