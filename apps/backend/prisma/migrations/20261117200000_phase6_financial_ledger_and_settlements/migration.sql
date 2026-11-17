-- Phase 6: Financial Ledger, Settlements and Reconciliation Exceptions Migration

-- 1. Alter SettlementStatus Enum
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'BLOCKED_PENDING_POLICY';
ALTER TYPE "SettlementStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- 2. Create Ledger & Reconciliation Enums
DO $$ BEGIN
    CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "EntryType" AS ENUM ('DEBIT', 'CREDIT');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "JournalSourceType" AS ENUM (
        'CHECKOUT_ONLINE_PAYMENT',
        'CASH_COLLECTION',
        'REFUND_INITIATION',
        'REFUND_COMPLETION',
        'SETTLEMENT_DISBURSEMENT',
        'MANUAL_ADJUSTMENT',
        'RECONCILIATION_CORRECTION'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "ReconciliationExceptionType" AS ENUM (
        'GATEWAY_CAPTURED_INTERNAL_PENDING',
        'INTERNAL_SUCCESSFUL_GATEWAY_FAILED',
        'AMOUNT_MISMATCH',
        'DUPLICATE_GATEWAY_PAYMENT',
        'REFUND_MISMATCH',
        'GATEWAY_TIMEOUT_UNCERTAIN'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE "ReconciliationStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'IGNORED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. Alter Existing Settlement Tables
ALTER TABLE "restaurant_settlements" 
    ADD COLUMN IF NOT EXISTS "total_refunds_paise" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "adjustment_paise" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS "policy_blocked_reason" TEXT,
    ADD COLUMN IF NOT EXISTS "notes" TEXT;

ALTER TABLE "settlement_items"
    ADD COLUMN IF NOT EXISTS "net_order_payout_paise" INTEGER NOT NULL DEFAULT 0;

-- 4. Create Ledger Accounts Table
CREATE TABLE IF NOT EXISTS "ledger_accounts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "restaurant_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ledger_accounts_code_key" ON "ledger_accounts"("code");
CREATE INDEX IF NOT EXISTS "ledger_accounts_restaurant_id_idx" ON "ledger_accounts"("restaurant_id");
CREATE INDEX IF NOT EXISTS "ledger_accounts_code_idx" ON "ledger_accounts"("code");

-- 5. Create Journal Entries Table
CREATE TABLE IF NOT EXISTS "journal_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entry_number" VARCHAR(64) NOT NULL,
    "description" TEXT NOT NULL,
    "source_type" "JournalSourceType" NOT NULL,
    "source_id" UUID,
    "posted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "posted_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "journal_entries_entry_number_key" ON "journal_entries"("entry_number");
CREATE INDEX IF NOT EXISTS "journal_entries_source_type_source_id_idx" ON "journal_entries"("source_type", "source_id");
CREATE INDEX IF NOT EXISTS "journal_entries_entry_number_idx" ON "journal_entries"("entry_number");

-- 6. Create Ledger Entry Lines Table
CREATE TABLE IF NOT EXISTS "ledger_entry_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "journal_entry_id" UUID NOT NULL,
    "account_id" UUID NOT NULL,
    "entry_type" "EntryType" NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entry_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ledger_entry_lines_journal_entry_id_idx" ON "ledger_entry_lines"("journal_entry_id");
CREATE INDEX IF NOT EXISTS "ledger_entry_lines_account_id_idx" ON "ledger_entry_lines"("account_id");

-- 7. Create Reconciliation Exceptions Table
CREATE TABLE IF NOT EXISTS "reconciliation_exceptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "exception_type" "ReconciliationExceptionType" NOT NULL,
    "checkout_id" UUID,
    "payment_id" UUID,
    "refund_id" UUID,
    "gateway_order_id" VARCHAR(100),
    "gateway_payment_id" VARCHAR(100),
    "gateway_refund_id" VARCHAR(100),
    "expected_amount_paise" INTEGER,
    "actual_amount_paise" INTEGER,
    "status" "ReconciliationStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_notes" TEXT,
    "resolved_by" UUID,
    "resolved_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reconciliation_exceptions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "reconciliation_exceptions_status_idx" ON "reconciliation_exceptions"("status");
CREATE INDEX IF NOT EXISTS "reconciliation_exceptions_exception_type_idx" ON "reconciliation_exceptions"("exception_type");

-- 8. Add Foreign Keys
DO $$ BEGIN
    ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_posted_by_fkey" FOREIGN KEY ("posted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "ledger_entry_lines" ADD CONSTRAINT "ledger_entry_lines_journal_entry_id_fkey" FOREIGN KEY ("journal_entry_id") REFERENCES "journal_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "ledger_entry_lines" ADD CONSTRAINT "ledger_entry_lines_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "ledger_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER TABLE "reconciliation_exceptions" ADD CONSTRAINT "reconciliation_exceptions_resolved_by_fkey" FOREIGN KEY ("resolved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
