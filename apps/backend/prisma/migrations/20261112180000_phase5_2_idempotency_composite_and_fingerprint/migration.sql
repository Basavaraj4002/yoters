-- DropIndex
DROP INDEX IF EXISTS "checkouts_idempotency_key_key";

-- AlterTable
ALTER TABLE "checkouts" ADD COLUMN IF NOT EXISTS "request_fingerprint" VARCHAR(64);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "checkouts_user_id_idempotency_key_key" ON "checkouts"("user_id", "idempotency_key");

