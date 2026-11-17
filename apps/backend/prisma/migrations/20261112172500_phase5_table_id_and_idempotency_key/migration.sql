-- AlterTable
ALTER TABLE "checkouts" ADD COLUMN     "idempotency_key" VARCHAR(64);

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "table_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "checkouts_idempotency_key_key" ON "checkouts"("idempotency_key");

-- CreateIndex
CREATE INDEX "orders_table_id_idx" ON "orders"("table_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_id_fkey" FOREIGN KEY ("table_id") REFERENCES "restaurant_tables"("id") ON DELETE SET NULL ON UPDATE CASCADE;

