# YOTERS — PHASE 7 QR CODE SECURITY ARCHITECTURE & DESIGN
## Tamper-Proof, Cryptographically Signed, and Revocable Table QR Lifecycle

**Date:** November 19, 2026  
**Status:** IMPLEMENTED & VERIFIED (PostgreSQL 17 Integration Passed)  
**Authoritative Documents:** Yoters Master PRD, REST API Specification, Phase 7 Implementation Report  

---

## 1. Executive Summary & Threat Model

In conventional dining environments, naive QR code implementations encode static URLs (e.g., `https://yoters.com/menu?table=5`). This static approach introduces critical security vulnerabilities:

1. **Table Swapping & Impersonation:** Malicious actors or confused patrons can manually modify the query string (changing `table=5` to `table=12`), causing orders and bills to be directed to unsuspecting diners.
2. **Off-Premise & Stale Ordering:** Diners photographing a printed QR code can subsequently place orders from outside the restaurant after vacating the table, disrupting kitchen operations.
3. **Replay & Concurrency Attacks:** Without versioning or active revocation, compromised or outdated QR codes remain active indefinitely.
4. **ID Enumeration:** Sequential integer table identifiers (`id=1`, `id=2`) allow automated scanning and reconnaissance of entire floor plans.

To address these vulnerabilities, Yoters implements an **authoritative cryptographic QR token architecture** powered by HMAC-SHA256 signatures, single-active-token lifecycle enforcement, non-sequential UUIDs, and automated audit logging.

```
       +-------------------------------------------------------+
       |                  Diner Scans Table QR                 |
       |  https://order.yoters.com/?token=<PAYLOAD>.<SIGNATURE> |
       +---------------------------+---------------------------+
                                   |
                                   v
       +-------------------------------------------------------+
       |       Stage 1: Structural Format & Delimiter Check    |
       +---------------------------+---------------------------+
                                   | Valid (2 parts)
                                   v
       +-------------------------------------------------------+
       |   Stage 2: Timing-Safe HMAC-SHA256 Signature Verify   |
       +---------------------------+---------------------------+
                                   | Match (constant-time)
                                   v
       +-------------------------------------------------------+
       |         Stage 3: Token Expiration (exp > now)         |
       +---------------------------+---------------------------+
                                   | Active (not expired)
                                   v
       +-------------------------------------------------------+
       |      Stage 4: Database Single-Active-Token Check      |
       |             (SHA-256 Hash Lookup in PostgreSQL)        |
       +---------------------------+---------------------------+
                                   | isRevoked == false
                                   v
       +-------------------------------------------------------+
       |      Stage 5: Table & Restaurant Operational Status    |
       |        (table.isActive && restaurant.isAccepting)      |
       +---------------------------+---------------------------+
                                   | Both Active
                                   v
              [ AUTHORIZED: Load Menu & Enable Ordering ]
```

---

## 2. Cryptographic Token Format & Payload Specification

### 2.1 Two-Segment URL-Safe String Structure
Every table QR code encodes a single URL-safe string structured as:
```text
<base64url(payload)>.<base64url(HMAC-SHA256(payload, secret))>
```
The two segments are joined by a single period (`.`) delimiter, matching standard compact web token structures without unnecessary JWT header overhead.

### 2.2 Token Payload Schema (`QrTokenPayload`)
```typescript
export interface QrTokenPayload {
  restaurantId: string;    // UUIDv4 of the restaurant
  tableId: string;         // UUIDv4 of the physical dining table
  tableNumber: string;     // Physical human-readable table identifier (e.g. "T-04")
  version: number;         // Token schema version (currently 1)
  iat: number;             // Issued-at Unix timestamp in milliseconds
  exp: number;             // Expiration Unix timestamp in milliseconds (default: iat + 90 days)
}
```

### 2.3 Cryptographic Integrity & Timing-Safe Verification
The signature is computed over the Base64URL-encoded payload string using HMAC-SHA256:
$$\text{Signature} = \text{base64url}\Big(\text{HMAC-SHA256}\big(\text{base64url}(payload),\, K_{\text{signing}}\big)\Big)$$

To protect against side-channel timing attacks where an attacker could deduce bytes of the signature based on early loop exit comparisons, signature comparison is executed using Node.js `crypto.timingSafeEqual`:
```typescript
signaturesMatch = crypto.timingSafeEqual(
  Buffer.from(signature, 'utf8'),
  Buffer.from(expectedSignature, 'utf8'),
);
```

---

## 3. Database Schema & Single-Active-Token Hygiene

### 3.1 Relational Architecture (`prisma/schema.prisma`)
```prisma
model RestaurantTable {
  id              String         @id @default(uuid()) @db.Uuid
  restaurantId    String         @map("restaurant_id") @db.Uuid
  tableNumber     String         @map("table_number") @db.VarChar(50)
  seatingCapacity Int            @default(4) @map("seating_capacity")
  sectionName     String?        @map("section_name") @db.VarChar(100)
  isActive        Boolean        @default(true) @map("is_active")
  createdAt       DateTime       @default(now()) @map("created_at") @db.Timestamptz
  updatedAt       DateTime       @default(now()) @updatedAt @map("updated_at") @db.Timestamptz

  restaurant      Restaurant     @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  qrTokens        TableQrToken[]
  orders          Order[]

  @@unique([restaurantId, tableNumber])
  @@index([restaurantId, isActive])
  @@map("restaurant_tables")
}

model TableQrToken {
  id           String          @id @default(uuid()) @db.Uuid
  restaurantId String          @map("restaurant_id") @db.Uuid
  tableId      String          @map("table_id") @db.Uuid
  tokenHash    String          @unique @map("token_hash") @db.VarChar(64)
  version      Int             @default(1)
  isRevoked    Boolean         @default(false) @map("is_revoked")
  createdAt    DateTime        @default(now()) @map("created_at") @db.Timestamptz

  restaurant   Restaurant      @relation(fields: [restaurantId], references: [id], onDelete: Cascade)
  table        RestaurantTable @relation(fields: [tableId], references: [id], onDelete: Cascade)

  @@index([restaurantId, tableId, isRevoked])
  @@map("table_qr_tokens")
}
```

### 3.2 Single-Active-Token Invalidation Mechanism
To prevent multiple valid QR codes from circulating simultaneously:
1. When restaurant staff generates a new QR code for a table via `POST /api/v1/qr/restaurants/:id/tables/:tableId/qr`, the backend executes a database transaction:
   ```typescript
   // Invalidate all existing tokens for this physical table
   await this.prisma.qrToken.updateMany({
     where: { tableId, isRevoked: false },
     data: { isRevoked: true },
   });

   // Insert the new active token record
   await this.prisma.qrToken.create({
     data: {
       restaurantId,
       tableId,
       tokenHash,
       version: 1,
       isRevoked: false,
     },
   });
   ```
2. Any previously printed QR code or cached scan immediately becomes invalid upon regeneration.
3. The raw cryptographic token is never stored in plaintext in the database; only its SHA-256 digest (`tokenHash`) is indexed, ensuring database administrators or leaked backups cannot be leveraged to mint valid customer requests.

---

## 4. Verification Engine (`QrService.validateQrToken`)

The backend verification engine processes all inbound table tokens across a strict 5-stage pipeline before returning authorization metadata:

| Stage | Check | Failure Exception | HTTP Status |
| :--- | :--- | :--- | :--- |
| **1. Structure** | Verify two-part format `<payload>.<sig>` | `UnauthorizedException('Malformed QR token structure')` | 401 Unauthorized |
| **2. Signature** | Constant-time HMAC-SHA256 signature match | `UnauthorizedException('Invalid QR token cryptographic signature')` | 401 Unauthorized |
| **3. Expiration** | Verify `payload.exp > Date.now()` | `UnauthorizedException('QR token has expired...')` | 401 Unauthorized |
| **4. Revocation** | Look up `tokenHash` in `table_qr_tokens`; check `isRevoked` | `UnauthorizedException('This table QR code has been revoked...')` | 401 Unauthorized |
| **5. Table State** | Verify physical table `isActive === true` | `ConflictException('Table is currently out of service')` | 409 Conflict |
| **6. Restaurant State** | Verify restaurant `isAcceptingOrders === true` | `ConflictException('Restaurant is currently closed')` | 409 Conflict |

---

## 5. Staff Revocation & Incident Management

### 5.1 On-Demand Revocation Endpoint
When physical table cards are damaged, stolen, or reassigned, staff can revoke all active QR tokens for that table in real time without generating a replacement:
- **Route:** `POST /api/v1/qr/restaurants/:restaurantId/tables/:tableId/qr/revoke`
- **Role Permissions:** `OWNER`, `MANAGER`, `KITCHEN_STAFF` (enforced via `StaffRolesGuard`).
- **Effect:** Immediately updates all non-revoked records for `tableId` to `isRevoked: true`.
- **Audit:** Emits an immutable audit log entry:
  ```json
  {
    "actorId": "usr-staff-uuid",
    "action": "QR_TOKENS_REVOKED",
    "resourceType": "restaurant_table",
    "resourceId": "table-uuid",
    "payload": {
      "restaurantId": "rest-uuid",
      "tableNumber": "T-04",
      "revokedCount": 1
    }
  }
  ```

---

## 6. Client Application Security & Error UX (`apps/qr-ordering-web`)

The mobile QR ordering web client parses token verification responses and renders purpose-built security screens:

```typescript
type QrErrorType = 'NONE' | 'INVALID' | 'REVOKED' | 'CLOSED' | 'TABLE_INACTIVE';
```

### 6.1 Client Error Resolution Matrix

| `QrErrorType` | Trigger Condition | Visual UX Banner | Diner Action |
| :--- | :--- | :--- | :--- |
| **`INVALID`** | Signature mismatch or malformed token | Red Warning Card: *"Invalid QR Code. Please scan the official QR code at your dining table."* | Re-scan table standee or call waiter |
| **`REVOKED`** | Token superseded or explicitly revoked | Amber Notice Card: *"QR Code Expired or Re-generated. Please ask your server for an updated QR code."* | Request server assistance |
| **`TABLE_INACTIVE`** | Physical table marked out of service | Orange Warning Card: *"Table Out of Service. This table is currently reserved or undergoing maintenance."* | Relocate table or request staff |
| **`CLOSED`** | Restaurant `isAcceptingOrders == false` | Slate Notice Card: *"Restaurant Currently Closed. The kitchen is not currently accepting incoming orders."* | View menu in read-only mode |
| **`NONE`** | Verified and active | Green Verified Badge: *"Table T-04 Verified • The Punjabi Rasoi"* | Full interactive cart and checkout enabled |

### 6.2 Context-Preserving Phone OTP Authentication
Anonymous guests scanning a table QR code can browse menus and construct complex multi-item carts without signing in. Upon proceeding to checkout:
1. The app displays an in-place Phone OTP authentication modal.
2. The user submits their phone number (`+91 98765 43210`) and receives a 6-digit SMS OTP.
3. Upon OTP verification, the JWT token is persisted to `localStorage('yoters_qr_jwt')`.
4. The cart, selected restaurant, and cryptographic table context remain completely intact, allowing instant order placement without cart resets.

---

## 7. Key Management & Rotation Strategy

### 7.1 Key Configuration
The cryptographic signing key is loaded from the environment:
- Environment Variable: `QR_SIGNING_SECRET`
- Fallback: Development default with strict warning logged in production mode.
- Key Length: 256 bits (32 bytes) cryptographically random string.

### 7.2 Zero-Downtime Rotation Protocol
For production key rotation:
1. Support secondary verification secrets (`QR_SIGNING_SECRET_PREVIOUS`).
2. Verify incoming tokens against primary key; if signature fails, attempt secondary key.
3. All new tokens minted via `POST /qr` use the primary secret.
4. After table standee reissue cycle (or standard 90-day expiry), decommission the previous key.
