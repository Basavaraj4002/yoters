# YOTERS — PHASE 6: DOUBLE-ENTRY FINANCIAL LEDGER DESIGN

## 1. Executive Summary

This specification defines the architecture, database schema, accounting invariant rules, and event triggers for the append-only, double-entry financial ledger of the Yoters multi-restaurant platform.

Every financial movement—online checkout captures, dining cash collections, order cancellations, refunds, fee deductions, and restaurant settlement disbursements—is captured as a balanced journal entry with integer-paise granularity.

---

## 2. Core Accounting Invariants

1. **Integer Arithmetic**: All monetary values are strictly stored in integer paise ($1\text{ INR} = 100\text{ paise}$). Floating-point values are prohibited in financial computations and database columns.
2. **Double-Entry Balance Equation**: Every journal entry strictly enforces:
   $$\sum \text{Debit Lines (paise)} = \sum \text{Credit Lines (paise)}$$
   Any attempt to commit an unbalanced transaction ($\Delta \neq 0$) is rejected with a `BadRequestException` before database writes.
3. **Append-Only Immutability**: Journal entries and ledger lines cannot be updated or deleted (`UPDATE` and `DELETE` operations are strictly disallowed). Corrections and reversals are recorded via new offsetting journal entries (`RECONCILIATION_CORRECTION` or `MANUAL_ADJUSTMENT`).
4. **Idempotency**: Postings enforce duplicate suppression using compound unique constraints or pre-check locks on `(sourceType, sourceId)`. Subsequent identical requests return the existing `JournalEntry` without re-posting lines.

---

## 3. Chart of Accounts

| Account Code | Account Name | Type | Normal Balance | Purpose |
|---|---|---|---|---|
| `1010_CASH_ON_HAND` | Cash Collected by Restaurant Staff | ASSET | DEBIT | Tracks physical cash collected directly by restaurant waitstaff for dine-in / takeaway orders. |
| `1020_GATEWAY_RECEIVABLE` | Razorpay Gateway Escrow / Receivable | ASSET | DEBIT | Funds captured and held by the payment gateway pending bank settlement into the platform master account. |
| `1030_PLATFORM_BANK` | Platform Operating Bank Account | ASSET | DEBIT | Yoters corporate bank account used for operational receipts and disbursement of merchant payouts. |
| `2010_MERCHANT_PAYABLE` | Merchant Net Payout Obligation | LIABILITY | CREDIT | Obligation owed to restaurant partners for food preparation and delivery fulfillment. |
| `2020_TAX_PAYABLE_GST` | GST Output Liability (18% on Commission)| LIABILITY | CREDIT | Goods and Services Tax collected on platform services payable to tax authorities. |
| `4010_PLATFORM_COMMISSION`| Platform Service Fee / Commission Revenue | REVENUE | CREDIT | Revenue earned by Yoters from restaurants as a percentage of gross order value. |
| `5010_REFUND_EXPENSE` | Customer Refunds & Cancellation Adjustments | EXPENSE | DEBIT | Outflow of funds credited back to customers upon rejection, cancellation, or dispute. |

---

## 4. Double-Entry Posting Rules by Financial Event

### Event 1: Online Payment Captured (`CHECKOUT_ONLINE_PAYMENT`)
- **Trigger**: Payment gateway signature verification (`verifyPaymentSignature`) or `payment.captured` webhook.
- **Journal Entries**:
  - `DEBIT 1020_GATEWAY_RECEIVABLE`: Full captured amount.
  - `CREDIT 2010_MERCHANT_PAYABLE`: Full captured amount (held as merchant payable until settlement cycle).
- **Invariant**: $\text{Debit} = \text{Credit} = \text{Checkout Total (paise)}$.

### Event 2: Physical Cash Collection (`CASH_COLLECTION`)
- **Trigger**: Restaurant staff records cash collected from diner (`OrdersService.recordCashCollection`).
- **Journal Entries**:
  - `DEBIT 1010_CASH_ON_HAND`: Physical cash retained by restaurant partner.
  - `CREDIT 2010_MERCHANT_PAYABLE`: Offsetting credit to reduce net platform payout obligation during settlement reconciliation.
- **Invariant**: $\text{Debit} = \text{Credit} = \text{Amount Collected (paise)}$.

### Event 3: Order Refund Completed (`REFUND_COMPLETION`)
- **Trigger**: Restaurant rejection automated refund (`rejectOrder`) or admin refund override (`initiateOrderRefund`).
- **Journal Entries**:
  - `DEBIT 2010_MERCHANT_PAYABLE`: Reverses the merchant payable liability for the cancelled order.
  - `CREDIT 1020_GATEWAY_RECEIVABLE`: Reduces gateway funds held (returned to customer bank/card).
- **Invariant**: $\text{Debit} = \text{Credit} = \text{Refund Amount (paise)}$.

### Event 4: Settlement Disbursement (`SETTLEMENT_DISBURSEMENT`)
- **Trigger**: Admin executes manual bank payout recording UTR transaction reference (`SettlementsService.recordManualDisbursement`).
- **Journal Entries**:
  - `DEBIT 2010_MERCHANT_PAYABLE`: Total merchant payable cleared ($\text{Net Payout} + \text{Commission} + \text{Tax}$).
  - `CREDIT 1030_PLATFORM_BANK`: Net cash wired to restaurant bank account ($\text{Net Payout}$).
  - `CREDIT 4010_PLATFORM_COMMISSION`: Platform commission retained ($\text{Commission}$).
  - `CREDIT 2020_TAX_PAYABLE_GST`: GST on commission retained ($\text{GST}$).
- **Invariant**:
  $$\text{DEBIT(2010)} = \text{CREDIT(1030)} + \text{CREDIT(4010)} + \text{CREDIT(2020)}$$

---

## 5. PostgreSQL Schema Definition

```prisma
model LedgerAccount {
  id              String            @id @default(uuid()) @db.Uuid
  code            String            @unique @db.VarChar(50)
  name            String            @db.VarChar(100)
  type            LedgerAccountType
  currency        String            @default("INR") @db.VarChar(3)
  restaurantId    String?           @map("restaurant_id") @db.Uuid
  createdAt       DateTime          @default(now()) @map("created_at") @db.Timestamptz

  restaurant      Restaurant?       @relation(fields: [restaurantId], references: [id], onDelete: SetNull)
  lines           LedgerEntryLine[]

  @@map("ledger_accounts")
}

model JournalEntry {
  id              String            @id @default(uuid()) @db.Uuid
  entryNumber     String            @unique @map("entry_number") @db.VarChar(64)
  description     String
  sourceType      JournalSourceType @map("source_type")
  sourceId        String?           @map("source_id") @db.Uuid
  postedBy        String?           @map("posted_by") @db.Uuid
  createdAt       DateTime          @default(now()) @map("created_at") @db.Timestamptz

  poster          User?             @relation("JournalPoster", fields: [postedBy], references: [id], onDelete: SetNull)
  lines           LedgerEntryLine[]

  @@index([sourceType, sourceId])
  @@map("journal_entries")
}

model LedgerEntryLine {
  id              String            @id @default(uuid()) @db.Uuid
  journalEntryId  String            @map("journal_entry_id") @db.Uuid
  accountId       String            @map("account_id") @db.Uuid
  entryType       EntryType         @map("entry_type")
  amountPaise     Int               @map("amount_paise")
  description     String?
  createdAt       DateTime          @default(now()) @map("created_at") @db.Timestamptz

  journalEntry    JournalEntry      @relation(fields: [journalEntryId], references: [id], onDelete: Cascade)
  account         LedgerAccount     @relation(fields: [accountId], references: [id])

  @@index([journalEntryId])
  @@index([accountId])
  @@map("ledger_entry_lines")
}
```
