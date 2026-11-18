# YOTERS — PHASE 6: RESTAURANT SETTLEMENT ENGINE DESIGN

## 1. Executive Summary

The Restaurant Settlement Engine aggregates fulfilled restaurant orders across defined operational billing cycles (e.g., daily, weekly, or custom date ranges), calculates platform commission deductions and applicable GST, nets out physical cash directly collected by restaurant staff, accounts for processed order refunds, and generates authoritative settlement statements.

In accordance with Yoters MVP operational safety requirements, payout disbursement does not execute automated live banking transfers. Instead, platform administrators review and approve draft statements, disburse funds via corporate net-banking, and log verifiable bank transaction reference (UTR) numbers in the platform.

---

## 2. Settlement Mathematical Formulation

For each restaurant within a billing cycle $[T_{\text{start}}, T_{\text{end}}]$:

### 2.1 Order Eligibility Invariant
An order $O_i$ is eligible for inclusion in settlement batch $S$ if and only if:
1. $O_i.\text{restaurantId} = S.\text{restaurantId}$
2. $O_i.\text{status} = \text{FULFILLED}$
3. $T_{\text{start}} \le O_i.\text{createdAt} \le T_{\text{end}}$
4. $O_i$ is not already linked to an existing active settlement item ($O_i.\text{settlementItem} = \text{NULL}$).

### 2.2 Aggregation Equations
1. **Gross Order Value**:
   $$\text{GrossPaise} = \sum_{i} O_i.\text{totalAmountPaise}$$
2. **Cash Collected In-Person**:
   $$\text{CashCollectedPaise} = \sum_{i} \sum_{c \in O_i.\text{cashCollections}} c.\text{amountCollectedPaise}$$
3. **Total Processed Refunds**:
   $$\text{RefundsPaise} = \sum_{i} \sum_{r \in O_i.\text{refunds}, r.\text{status} = \text{PROCESSED}} r.\text{amountPaise}$$

### 2.3 Commission & Tax Calculations
Commission and tax rates are expressed dynamically in Basis Points ($1\% = 100\text{ bps}$):
1. **Platform Commission**:
   $$\text{CommissionPaise} = \left\lfloor \frac{\text{GrossPaise} \times \text{CommissionBps}}{10000} + 0.5 \right\rfloor$$
2. **GST Output on Commission (Configurable & Policy-Guarded)**:
   $$\text{TaxPaise} = \left\lfloor \frac{\text{CommissionPaise} \times \text{GstRateBps}}{10000} + 0.5 \right\rfloor$$

> [!IMPORTANT]
> **GST Policy Status and Provisional Guardrails**:
> - The GST rate is dynamically configurable via `FINANCE_GST_RATE_BPS` (defaults to 1800 bps / 18% if unspecified).
> - Platform tax policy approval is governed by `FINANCE_TAX_POLICY_APPROVED` (boolean).
> - **Unapproved Policy Handling**: Because formal corporate tax sign-off on the exact tax base (e.g., GST strictly on platform commission vs. Section 9(5) ECO restaurant service rules vs. Section 52 TCS) is pending, any settlement generated while `taxPolicyApproved` is `false` is automatically marked as `BLOCKED_PENDING_POLICY` with statement notes explicitly labeled:
>   `[PROVISIONAL TAX] Tax on commission calculated at provisional <bps> bps pending approved corporate tax policy.`
> - Both `approveSettlement()` and `recordManualDisbursement()` strictly block execution and throw `BadRequestException` when `taxPolicyApproved` is `false`, preventing unauthorized or irreversible bank disbursements based on unapproved tax assumptions.

### 2.4 Net Merchant Payout
Physical cash already collected and retained in the restaurant cash drawer is subtracted from the payout obligation. Any processed refunds are also deducted:
$$\text{NetPayoutPaise} = \text{GrossPaise} - \text{CashCollectedPaise} - \text{RefundsPaise} - \text{CommissionPaise} - \text{TaxPaise}$$

If $\text{NetPayoutPaise} < 0$, the restaurant retains more cash than their net platform earnings for that cycle. The negative balance is carried over as an adjustment offset into the next cycle.

---

## 3. Settlement State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT : generateSettlementBatch() [Policy Approved]
    [*] --> BLOCKED_PENDING_POLICY : Commission Unconfigured OR Tax Policy Unapproved
    
    BLOCKED_PENDING_POLICY --> CANCELLED : Admin Cancels Batch
    
    DRAFT --> APPROVED : approveSettlement() [Admin Check + Approved Policy]
    DRAFT --> CANCELLED : cancelSettlement() [Orders Released]
    
    APPROVED --> DISBURSED : recordManualDisbursement() [With UTR + Approved Policy]
    APPROVED --> CANCELLED : cancelSettlement() [Orders Released]
    
    DISBURSED --> [*] : Double-Entry Ledger Disbursed
    CANCELLED --> [*] : Orders Available For Next Cycle
```

### State Definitions:
1. `DRAFT`: Batch generated, financial computations verified, orders locked into settlement items, tax policy verified as approved.
2. `BLOCKED_PENDING_POLICY`: Either the restaurant's `commissionRatePercentage` is null/unconfigured, OR `taxPolicyApproved` is `false`. Payout calculation is suspended or flagged as provisional until policy is approved by administrators. Approval and disbursement are strictly blocked.
3. `APPROVED`: Financial administrator has verified the itemized statements, tax policy is verified as approved, and authorized disbursement.
4. `DISBURSED`: Funds have been transferred via bank transfer; UTR reference recorded; balanced double-entry journal entry posted to general ledger.
5. `CANCELLED`: Batch abandoned before disbursement; child settlement items are deleted and orders are returned to the unsettled pool.

---

## 4. Manual Bank Disbursement Protocol

1. **Prerequisite**: Settlement is in `APPROVED` state.
2. **Execution**: Platform financial team initiates NEFT/RTGS/IMPS transfer from platform operating bank account (`1030_PLATFORM_BANK`) to the restaurant's registered bank account.
3. **Evidence Recording**:
   - HTTP Endpoint: `POST /api/v1/settlements/:id/disburse`
   - Payload:
     ```json
     {
       "payoutTransactionRef": "UTR-HDFC-99201481",
       "notes": "Processed via HDFC Corporate Portal batch 202611"
     }
     ```
4. **General Ledger Posting**:
   Trigger automatically generates a balanced journal entry:
   - `DEBIT 2010_MERCHANT_PAYABLE`: Net Payout + Commission + GST.
   - `CREDIT 1030_PLATFORM_BANK`: Net Payout.
   - `CREDIT 4010_PLATFORM_COMMISSION`: Commission revenue.
   - `CREDIT 2020_TAX_PAYABLE_GST`: GST liability.
