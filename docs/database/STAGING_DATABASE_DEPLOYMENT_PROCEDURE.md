# YOTERS — PostgreSQL Staging & Production Deployment Runbook

**Document Owner:** Database Architect & Senior DevOps Engineer  
**Target Engine:** PostgreSQL 15+ (AWS RDS / Supabase / Managed Cluster)  
**Baseline Migration:** `0_init_baseline`  
**Last Verified:** November 12, 2026  

---

## 1. Staging Deployment Procedures

### 1.1 Fresh Staging Database Setup
For a newly provisioned PostgreSQL instance:
```bash
# 1. Set environment connection string (enforce SSL)
export DATABASE_URL="postgresql://yoters_admin:<PASSWORD>@<STAGING_HOST>:5432/yoters_staging?schema=public&sslmode=require"

# 2. Apply all version-controlled migrations
cd apps/backend
npx prisma migrate deploy

# 3. Seed development/staging mock data (Optional, staging only)
npm run prisma:seed
```

### 1.2 Existing Staging Database (Baselining Procedure)
If the database already contains tables generated during development or initial testing:
```bash
# Check current migration status
npx prisma migrate status

# Mark the baseline migration as already applied to avoid duplicate table creation errors
npx prisma migrate resolve --applied 0_init_baseline

# Verify all migrations are synchronized
npx prisma migrate status
```

### 1.3 Verifying Migration History
Run the following SQL query on the PostgreSQL cluster to ensure migration integrity:
```sql
SELECT 
    id, 
    migration_name, 
    started_at, 
    finished_at, 
    applied_steps_count, 
    rolled_back_at 
FROM "_prisma_migrations" 
ORDER BY started_at ASC;
```
Expected output: Exactly one entry for `0_init_baseline` with `rolled_back_at IS NULL` and `applied_steps_count = 1`.

---

## 2. Backup & Point-In-Time Recovery (PITR) Runbook

### 2.1 Pre-Deployment Full Backup Creation
Always take a snapshot before running any schema changes:
```bash
# Set connection parameters
export PGHOST="staging-db.yoters.internal"
export PGUSER="yoters_backup_user"
export PGDATABASE="yoters_staging"
export PGPASSWORD="<SECURE_BACKUP_PASSWORD>"

# Create compressed custom-format backup
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
pg_dump -Fc --no-acl --no-owner -v \
  -f "/var/backups/yoters/yoters_staging_pre_deploy_${TIMESTAMP}.dump"
```

### 2.2 Backup Verification & Restoration Drill
To test restoration into an isolated verification database (`yoters_restore_test`):
```bash
# 1. Create temporary database
createdb -h $PGHOST -U $PGUSER yoters_restore_test

# 2. Restore from dump file
pg_restore --clean --if-exists --no-acl --no-owner -v \
  -h $PGHOST -U $PGUSER -d yoters_restore_test \
  "/var/backups/yoters/yoters_staging_pre_deploy_${TIMESTAMP}.dump"

# 3. Verify table and row count integrity
psql -h $PGHOST -U $PGUSER -d yoters_restore_test -c "SELECT count(*) FROM users;"
psql -h $PGHOST -U $PGUSER -d yoters_restore_test -c "SELECT count(*) FROM orders;"

# 4. Tear down verification database
dropdb -h $PGHOST -U $PGUSER yoters_restore_test
```

### 2.3 Point-In-Time Recovery (PITR) Standards
- **WAL Archiving:** Continuous Write-Ahead Log (WAL) archiving to encrypted S3 bucket (`s3://yoters-db-wal-archive/`).
- **Retention Period:** 7 days for Staging, 30 days for Production.
- **RPO (Recovery Point Objective):** $\le 5$ minutes.
- **RTO (Recovery Time Objective):** $\le 30$ minutes.

---

## 3. Database Connection Security Checklist

- [x] **Enforce SSL/TLS in Transit:** All connections must specify `sslmode=require` or `sslmode=verify-full`.
- [x] **Connection Pool Sizing:** Backend instances configure `connection_limit=25` to prevent exhausting PostgreSQL `max_connections` (100).
- [x] **Least Privilege Role Segregation:**
  - `yoters_app`: Has `SELECT`, `INSERT`, `UPDATE`, `DELETE` on all application tables. Cannot `DROP TABLE` or `ALTER SCHEMA`.
  - `yoters_migrator`: Used only during CI/CD migration pipeline with DDL permissions.
  - `yoters_backup`: Read-only access for `pg_dump`.
- [x] **Lock File Integrity:** `apps/backend/prisma/migrations/migration_lock.toml` committed with `provider = "postgresql"`.

