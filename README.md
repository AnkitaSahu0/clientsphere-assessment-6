# ClientSphere — Enterprise CRM, Sales Pipeline & Workflow Automation Platform

**Project 06** implementation delivering all 15 hands-on assessments: a multi-tenant, responsive CRM with many-to-many contact/company relationships, collaborative opportunity teams, Python FastAPI lead scoring and sales intelligence, idempotent workflow automation, RBAC with field-level masking, Docker orchestration, CI/CD pipelines, OpenAPI/Postman docs, and incident RCAs.

---

## Architecture Overview

- **Frontend (`apps/web`)**: Next.js App Router, React 19, TypeScript, Tailwind CSS, TanStack Query, Zod.
- **Core Backend (`apps/api`)**: Node.js, Express 5, TypeScript, JWT access + rotating refresh tokens, RBAC + field policies, PostgreSQL (`pg` or embedded `@electric-sql/pglite` for zero-dependency local dev), Redis/BullMQ with DB-backed fallback worker.
- **Intelligence Service (`services/intelligence`)**: Python 3, FastAPI, Pydantic — CSV normalization, duplicate candidate detection, explainable lead scoring, pipeline conversion, sales velocity, and weighted forecasting.

See [docs/architecture.md](docs/architecture.md) for Mermaid system, ER, and data-flow diagrams and [docs/assessments/README.md](docs/assessments/README.md) for the complete 15-assessment mapping.

---

## Prerequisites

- **Local Mode (No Docker required)**: Node.js 22+, npm 10+, Python 3.11+
- **Container Mode**: Docker & Docker Compose v2

---

## Local Setup & Run Instructions

1. **Copy environment template** (never commit `.env`):
   ```bash
   cp .env.example .env
   ```

2. **Install dependencies**:
   ```bash
   npm install --workspace=apps/api
   npm install --workspace=apps/web
   pip install -r services/intelligence/requirements.txt
   ```

3. **Run database migrations & seed organizational users**:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```

4. **Start all services** (in separate terminals):
   ```bash
   # Terminal 1: Python FastAPI Intelligence Service (:8000)
   npm run dev:intelligence

   # Terminal 2: Express Core CRM API (:4000)
   npm run dev:api

   # Terminal 3: Automation Worker
   npm run dev:worker

   # Terminal 4: Next.js Web UI (:3000)
   npm run dev:web
   ```

5. **Open Application & API Docs**:
   - Home Page & CRM UI: `http://localhost:3000`
   - Swagger OpenAPI UI: `http://localhost:4000/api/v1/docs`
   - FastAPI Swagger Docs: `http://127.0.0.1:8000/docs`

---

## Seeded Organizational Accounts (5 PDF Personas)

All seeded accounts share the configurable seed password (`SEED_USER_PASSWORD` or default `ClientSphere#2026`):

| Persona Role | Email | Name |
|---|---|---|
| `crm_admin` | `elena.vance@clientsphere.io` | Elena Vance |
| `sales_manager` | `marcus.chen@clientsphere.io` | Marcus Chen |
| `sales_rep` | `priya.nair@clientsphere.io` | Priya Nair |
| `sales_rep` (EMEA) | `david.okafor@clientsphere.io` | David Okafor |
| `marketing_user` | `sophie.laurent@clientsphere.io` | Sophie Laurent |
| `support_user` | `carlos.mendez@clientsphere.io` | Carlos Mendez |

---

## Running Automated Tests & Benchmarks

```bash
# Express API integration & regression tests
npm run test:api

# Python FastAPI tests & 1,000-row CSV benchmark
npm run test:intelligence
python services/intelligence/benchmark.py

# Frontend React Testing Library tests
npm run test:web

# End-to-End Playwright tests (requires running web + api servers)
npx playwright test tests/e2e/clientsphere.spec.ts
```

---

## Docker Stack & Production Deployment

- **Local / Staging Full Stack** (PostgreSQL 16, Redis 7, FastAPI, Express API, Worker, Next.js):
  ```bash
  docker compose up --build -d
  ```
- **Production Hardened Stack** (Nginx TLS reverse proxy, private internal DB/Redis/FastAPI network):
  ```bash
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
  ```
- **Database Backup & Restore**: `deploy/scripts/backup.sh` and `deploy/scripts/restore.sh`.

---

## Documented Design Trade-Offs & Sandbox Scope

- **Database Adapter (`apps/api/src/db/client.ts`)**: Uses `pg.Pool` when `DATABASE_URL` starts with `postgres://`/`postgresql://` and `@electric-sql/pglite` (real PostgreSQL WASM engine) when running locally without an external Postgres daemon. This preserves 100% genuine PostgreSQL SQL, constraints, JSONB, and transactions in both modes.
- **External Integrations (Assessment 08)**: Email and Calendar providers run as audited local sandboxes (`email_sandbox`, `calendar_sandbox`) while enforcing real consent opt-out checks, idempotency keys, and HMAC-SHA256 webhook signature verification.
- **Incident RCAs**: Full Root Cause Analyses and regression test mappings are in [docs/incidents/README.md](docs/incidents/README.md).
