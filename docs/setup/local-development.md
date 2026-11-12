# YOTERS Local Development & Infrastructure Guide

**Platform:** YOTERS Restaurant Ordering Platform  
**Target Environment:** Local Workstations (macOS, Linux, Windows WSL2/Native)  
**Document Version:** 1.0.0  
**Status:** Approved  

---

## 1. Prerequisites

Before setting up the project, ensure your local development workstation has the following runtimes installed:

| Tool | Recommended Version | Verification Command |
| :--- | :--- | :--- |
| **Node.js** | `>= 20.x` (LTS) or `>= 22.x` | `node -v` |
| **npm** | `>= 10.x` | `npm -v` |
| **Docker & Docker Compose** | Latest Desktop / Engine | `docker --version`, `docker compose version` |
| **Flutter SDK** | `>= 3.9.x` | `flutter --version` |
| **PostgreSQL Client (Optional)** | `16.x` | `psql --version` |

---

## 2. Environment Configuration

1. Clone the repository and navigate to the project root:
   ```bash
   git clone <repository_url> youters
   cd youters
   ```

2. Copy the development environment template to active `.env`:
   ```bash
   cp .env.development .env
   # Or on Windows PowerShell:
   Copy-Item .env.development .env
   ```

3. Default environment variables pre-configured for local development:
   - `PORT=3000`
   - `DATABASE_URL=postgresql://postgres:1234@localhost:5432/yoters?schema=public`
   - `REDIS_HOST=localhost`
   - `REDIS_PORT=6379`

---

## 3. Database & Supporting Services Setup (Docker)

To start PostgreSQL 16 and Redis 7 in isolated containers:

```bash
# Start PostgreSQL and Redis in the background
npm run docker:up

# Verify containers are running and healthy
docker compose -f infrastructure/docker/docker-compose.yml ps
```

The database container is pre-configured with:
- **Database:** `yoters`
- **Username:** `postgres`
- **Password:** `1234`
- **Exposed Port:** `5432`

To shut down services:
```bash
npm run docker:down
```

---

## 4. Dependency Installation & Building

1. Install all monorepo workspace dependencies:
   ```bash
   npm install
   ```

2. Build shared packages:
   ```bash
   npm run build --workspace=@yoters/shared-types
   npm run build --workspace=@yoters/api-contracts
   ```

3. Generate the Prisma database client:
   ```bash
   npm run prisma:generate
   ```

---

## 5. Database Migrations & Seeding

1. Execute Prisma migrations to apply the relational schema to PostgreSQL:
   ```bash
   npm run prisma:migrate --workspace=@yoters/backend
   ```

2. Seed initial Bengaluru test restaurants, menus, and users:
   ```bash
   npm run prisma:seed --workspace=@yoters/backend
   ```

---

## 6. Running the Backend Application

1. Start the NestJS backend in hot-reload development mode:
   ```bash
   npm run backend:dev
   ```

2. Verify backend availability:
   - **Health Endpoint:** `http://localhost:3000/api/v1/health`
   - **Liveness Probe:** `http://localhost:3000/api/v1/health/liveness`
   - **Readiness Probe:** `http://localhost:3000/api/v1/health/readiness`
   - **Interactive Swagger UI:** `http://localhost:3000/api/docs`

---

## 7. Running Tests & Code Quality Checks

```bash
# Run backend unit tests
npm run backend:test

# Run test coverage
npm run test:cov --workspace=@yoters/backend

# Run linting across all workspaces
npm run lint

# Check code formatting
npm run format:check
```

---

## 8. Deployment Foundation

Production container images are defined via multi-stage Docker builds:
```bash
docker build -t yoters-backend:latest -f apps/backend/Dockerfile .
```
The Dockerfile uses unprivileged `node` user execution, `dumb-init` process supervision, and pruned production dependencies.

