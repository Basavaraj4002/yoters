# YOTERS — Database Safety, Baselining & Rollback Strategy

**Product:** YOTERS Multi-Channel Restaurant Ordering Platform  
**Target Launch Location:** Bengaluru, Karnataka, India  
**Date:** November 12, 2026  
**Auditor:** Database Architect & Senior DevOps Engineer  
**Status:** Baseline Migration Initialized  

---

## 1. Database Baselining & Schema Governance

### A. Baselined Migration History
The YOTERS PostgreSQL relational schema has been version-controlled using the official Prisma baseline migration procedure:
- **Baseline Migration Directory:** `apps/backend/prisma/migrations/0_init_baseline/migration.sql`
- **Tables Baselined:** 24 relational tables across 8 core domains.
- **Enums Baselined:** 15 custom PostgreSQL ENUM types.
- **Constraints & Indexes:** 48 foreign keys with cascade/restrict rules, 32 composite and single-column indexes.

### B. Standard Deployment Procedure on Existing Databases
When deploying to existing environments (where tables already exist and contain data):
```bash
# 1. Inspect migration status without modifying database
npx prisma migrate status

# 2. Mark the baseline migration as already applied (WITHOUT executing DDL or dropping data)
npx prisma migrate resolve --applied 0_init_baseline

# 3. For future incremental migrations, deploy cleanly
npx prisma migrate deploy
```

---

## 2. Backup & Rollback Strategy

### A. Pre-Migration Automated Backup
Before applying any future migration in staging or production environments, execute an automated pg_dump snapshot:
```bash
# Snapshot entire database schema and data into compressed format
pg_dump -U postgres -h localhost -p 5432 -F c -b -v -f "backups/yoters_pre_migration_$(date +%Y%m%d_%H%M%S).dump" yoters
```

### B. Point-in-Time Recovery & Rollback Procedure
If a migration fails or must be rolled back:
1. **Stop Application Backend:** Prevent incoming writes by stopping the backend container:
   ```bash
   docker stop yoters-backend
   ```
2. **Restore Snapshot:**
   ```bash
   pg_restore -U postgres -h localhost -p 5432 -d yoters --clean --if-exists -v "backups/yoters_pre_migration_<timestamp>.dump"
   ```
3. **Resolve Migration State in Prisma:**
   ```bash
   npx prisma migrate resolve --rolled-back <failed_migration_name>
   ```
4. **Restart Backend:**
   ```bash
   docker start yoters-backend
   ```

---

## 3. Strict Non-Destructive Migration Rules
1. **Never Drop Production Tables:** Tables and columns must never be dropped in production without a multi-phase migration (Phase 1: deprecate column/ignore in code; Phase 2: verify zero reads; Phase 3: drop column).
2. **Safe Column Additions:** New columns must either be optional (nullable) or provide a sensible default value.
3. **No Unapproved Schema Resets:** `prisma migrate reset` and `prisma db push --force-reset` are strictly prohibited in staging and production.

