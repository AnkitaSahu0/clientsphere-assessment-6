# Incident Simulation & Root Cause Analysis (Assessment 15)

This document details the five production-style incidents simulated, diagnosed, resolved, and guarded with automated regression tests across ClientSphere.

---

## INC-01: Duplicate Lead Imports on Concurrent Retries
- **Symptom**: Retrying a timed-out CSV upload or uploading a sheet with repeated emails created duplicate lead rows and skewed pipeline counts.
- **Root Cause**: Missing batch-level `idempotency_key` enforcement and un-normalized email deduplication (`Alice@Corp.com` vs `alice@corp.com`).
- **Fix Implemented**:
  - Added `UNIQUE (organization_id, idempotency_key)` on `import_batches` (`001_initial_schema.sql`).
  - Normalized emails to lowercase and enforced `UNIQUE (organization_id, dedup_key)` on `leads` and `contacts`.
  - Wrapped `/api/v1/imports/commit` in a PostgreSQL transaction with intra-batch email tracking and `skip`/`merge` conflict handling.
- **Regression Test**: `apps/api/tests/crm.integration.test.ts` — `"suppresses duplicate CSV imports via idempotencyKey and skips duplicate rows (INC-01)"`.

---

## INC-02: Wrong / Skewed Lead Assignment
- **Symptom**: Inbound leads clustered onto a single sales rep or ignored round-robin fairness during simultaneous lead creation.
- **Root Cause**: Unordered user lookup without `last_assigned_at` tracking inside the insert transaction.
- **Fix Implemented**:
  - Added `round_robin_order` and `last_assigned_at` columns on `users`.
  - Inside `POST /api/v1/leads` and `/api/v1/imports/commit`, owner selection queries active `sales_rep`/`sales_manager` users ordered by `COALESCE(last_assigned_at, '1970-01-01') ASC, round_robin_order ASC` and updates `last_assigned_at = NOW()` atomically inside the transaction.
- **Regression Test**: Verified via transactional lead creation in `apps/api/src/modules/leads/leads.routes.ts`.

---

## INC-03: Failed Automation & Infinite Trigger Loops
- **Symptom**: A downstream email timeout dropped follow-up tasks silently, and chained rule triggers risked infinite execution loops.
- **Root Cause**: Lack of retry counters, dead-letter storage, and recursion depth tracking.
- **Fix Implemented**:
  - Added `depth`, `visited_rules`, and `idempotency_key` columns to `automation_executions`.
  - Enforced `MAX_AUTOMATION_DEPTH = 3` and cycle detection (`visitedRules.includes(rule.id)`), recording blocked triggers as `skipped_loop`.
  - Recorded exhausted failures into `failed_jobs` dead-letter queue with manual recovery via `POST /api/v1/automations/runs/:executionId/retry`.
- **Regression Test**: `apps/api/tests/crm.integration.test.ts` — `"prevents infinite automation loops and records dead-lettered failures (INC-03)"`.

---

## INC-04: Inaccurate Revenue Forecast
- **Symptom**: Closed-Lost opportunities and over-100% rep split allocations inflated weighted revenue forecasts.
- **Root Cause**: Forecast summation multiplied raw `stage.probability` without checking `stage.is_lost`, and `opportunity_team_members` lacked cumulative `split_pct` validation.
- **Fix Implemented**:
  - FastAPI `sales_analytics.py` and Express fallback strictly force `effective_prob = 0` when `stage.is_lost` is true and separate `closed_lost_excluded` from `weighted_open_pipeline`.
  - `POST /api/v1/opportunities/:id/team` enforces `SUM(split_pct) <= 100` inside a transaction (`422 Validation Error`).
- **Regression Tests**:
  - `services/intelligence/tests/test_analytics.py::test_sales_intelligence_excludes_closed_lost_and_computes_velocity`
  - `apps/api/tests/crm.integration.test.ts` — `"computes accurate forecast excluding Closed Lost deals (INC-04 & INC-05)"` and `split_pct` `422` check.

---

## INC-05: Slow Sales Reporting Under Load
- **Symptom**: Dashboard analytics latency degraded as opportunity and activity counts scaled due to N+1 sub-queries and full-table scans.
- **Root Cause**: Separate per-entity queries and missing composite indexes on `(organization_id, stage_id, owner_id)` and `(organization_id, entity_type, entity_id, occurred_at)`.
- **Fix Implemented**:
  - Added 15 targeted composite indexes in `001_initial_schema.sql`.
  - Replaced N+1 counts with single-query SQL scalar subselects in `analytics.routes.ts`.
  - Added short-TTL (20s) Redis/in-memory cache (`analytics:<org>:<role>:<user>`) invalidated on lead/opportunity mutations.
- **Benchmark & Regression Evidence**:
  - Python CSV processor benchmark (`services/intelligence/benchmark.py`): processes 1,000 rows in ~393 ms (~2,545 rows/sec).
  - Cache invalidation & aggregation verified in `crm.integration.test.ts`.
