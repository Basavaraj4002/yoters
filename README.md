# YOTERS — Multi-Channel Restaurant Ordering Platform

[![Architecture: Modular Monolith](https://img.shields.io/badge/Architecture-Modular%20Monolith-blue.svg)](docs/architecture/system-architecture.md)
[![Database: PostgreSQL 16](https://img.shields.io/badge/Database-PostgreSQL%2016-blue.svg)](docs/database/schema-design.md)
[![API: REST v1](https://img.shields.io/badge/API-REST%20v1-green.svg)](docs/api/rest-api-spec.md)
[![Launch City: Bengaluru](https://img.shields.io/badge/Launch-Bengaluru%2C%20IN-orange.svg)](docs/requirements/prd.md)

---

## 1. Overview

**YOTERS** is a complete, integrated, production-oriented restaurant ordering platform connecting **Customers**, **Restaurants**, and **Yoters Administration**. 

Unlike single-restaurant ordering apps, YOTERS natively supports **Multi-Restaurant Carts and Checkouts**: a customer can order from multiple dining establishments in a single checkout with one payment method, creating decoupled child orders with independent fulfilment lifecycles (Dine-in, Takeaway, and Delivery).

### Core Capabilities
- **Customer Application (Flutter):** Zero-login public discovery, menu browsing, multi-restaurant cart, single-payment checkout, dine-in QR scanner, live order tracking.
- **Restaurant Dashboard (Next.js):** Kitchen Display System (KDS), child order acceptance/rejection, fulfilment tracking, menu 86-ing, operating hours, delivery boundaries.
- **Admin Dashboard (Next.js):** Restaurant KYC/onboarding, global commission rates, platform delivery limits, settlement approvals, audit logging.
- **QR Web Ordering (Next.js Responsive Web):** Zero-install dine-in browser ordering via cryptographically signed table QR codes.
- **Backend (NestJS Modular Monolith):** Centralized business rules, ACID transactions, Razorpay webhook signature verification, cash collection ledgers, RBAC, and tenant isolation.

---

## 2. Monorepo Structure

```
yoters/
├── apps/
│   ├── customer-app/              # Flutter customer mobile application
│   ├── restaurant-dashboard/      # Next.js + React restaurant portal
│   ├── admin-dashboard/           # Next.js + React platform admin portal
│   ├── web-landing/               # Customer web & QR table ordering portal (Port 3004)
│   └── backend/                   # NestJS modular monolith REST API
├── packages/
│   ├── api-contracts/             # Shared API DTOs and client contracts
│   ├── shared-types/              # Domain enums, entities, and status models
│   └── shared-config/             # Shared TypeScript, ESLint, and Prettier rules
├── infrastructure/
│   ├── docker/                    # Docker Compose configs (PostgreSQL, Redis)
│   ├── database/                  # Prisma schema, migrations, and seeds
│   ├── deployment/                # Production container specifications
│   └── monitoring/                # Health check and telemetry configurations
├── docs/
│   ├── requirements/              # PRD and end-to-end user journeys
│   ├── architecture/              # System architecture, component diagrams
│   ├── database/                  # Database DDL, ERD, indexes, and constraints
│   ├── api/                       # REST API v1 specification and contracts
│   ├── security/                  # Threat model, STRIDE, QR and payment security
│   └── decisions/                 # Architectural Decision Records (ADRs)
├── scripts/                       # Monorepo management and build scripts
├── .env.example                   # Environment configuration template
├── README.md                      # Project root documentation
└── PROJECT_STATUS.md              # Real-time phase tracking and milestone log
```

---

## 3. Database Specification

- **Engine:** PostgreSQL 16+
- **Database Name:** `yoters`
- **Default User:** `postgres`
- **Default Password:** `1234`
- **Default Port:** `5432`
- **Connection URI:** `postgresql://postgres:1234@localhost:1234/yoters?schema=public`

---

## 4. Documentation Index

Comprehensive engineering specifications are located under `/docs`:

1. [Product Requirements Document (PRD)](docs/requirements/prd.md) — 17 functional domains, multi-restaurant engine, payment rules.
2. [End-to-End User Journeys](docs/requirements/user-journeys.md) — 16 step-by-step customer, restaurant, and admin workflows.
3. [System Architecture Specification](docs/architecture/system-architecture.md) — Component diagrams, request pipelines, order and payment lifecycles.
4. [Relational Database Design](docs/database/schema-design.md) — Normalized schemas, tables, primary/foreign keys, indexes, and constraints.
5. [REST API Specification](docs/api/rest-api-spec.md) — Unified JSON envelopes, endpoints, request DTOs, response schemas, and errors.
6. [Security Architecture & Threat Model](docs/security/threat-model.md) — STRIDE matrix, zero frontend trust, HMAC QR security, webhook verification.
7. [Architectural Decision Register (ADR)](docs/decisions/decision-register.md) — Analysis of 6 unresolved business decisions and safe technical abstractions.
8. [Phase 0 Acceptance Checklist](docs/acceptance-checklist.md) — Acceptance criteria validation.

---

## 5. Development Principles

1. **Zero Frontend Trust:** Prices, taxes, delivery fees, discounts, and payment status are strictly calculated and validated on the backend.
2. **ACID Transactions:** Multi-restaurant parent checkouts and child orders are created atomically inside database transactions.
3. **Decoupled State Machines:** Order fulfilment state is strictly isolated from financial payment state.
4. **Tenant Isolation:** Restaurant managers and staff can only access and modify data belonging to their verified `restaurant_id`.
5. **No Fake Stubs:** Non-functional buttons, fake placeholders, or unverified mock data are strictly prohibited in completed deliverables.

---

## 6. Running & Testing

### 6.1 Backend API
```bash
# Run unit & controller test suite (11 suites, 69 tests)
npm run test --workspace=@yoters/backend

# Production build
npm run build --workspace=@yoters/backend

# Development server
npm run dev --workspace=@yoters/backend
```
npm run backend:dev


### 6.2 Customer Mobile Application (Flutter)
```bash
cd apps/customer-app

# Run all unit & widget tests (14 tests)
flutter test

# Static code analysis
flutter analyze
```

### 6.3 Web Applications (Next.js 14)
```bash
# Restaurant Operations Portal (KDS & Menu)
npm run build --workspace=@yoters/restaurant-dashboard
npm run dev --workspace=@yoters/restaurant-dashboard    # Port 3001

# Platform Admin Portal (KYC & Audit)
npm run build --workspace=@yoters/admin-dashboard
npm run dev --workspace=@yoters/admin-dashboard          # Port 3002

# Dine-In QR Ordering Web Client
npm run build --workspace=@yoters/web-landing
npm run dev --workspace=@yoters/web-landing              # Port 3004
```
npm run landing:dev

npx localtunnel --port 3000