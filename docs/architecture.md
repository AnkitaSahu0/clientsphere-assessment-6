# ClientSphere Architecture & Diagrams

## 1. System Architecture Diagram

```mermaid
flowchart LR
    Client["Browser / Mobile UI"] -->|HTTPS / TLS| Nginx["Nginx Reverse Proxy"]
    Nginx -->|SSR / App Router| Web["Next.js Frontend (:3000)"]
    Nginx -->|/api/v1/*| API["Express Core CRM API (:4000)"]
    Web -->|REST + JWT| API
    API -->|SQL / Transactions| PG[("PostgreSQL 16 (System of Record)")]
    API -->|Cache & Job Queue| Redis[("Redis 7 + BullMQ")]
    Worker["Automation Worker"] -->|Poll / Consume| Redis
    Worker -->|Execute & Audit| PG
    API -->|CSV Scoring & Analytics HTTP| FastAPI["Python FastAPI Intelligence (:8000)"]
    Ext["External Webhooks & Lead Forms"] -->|HMAC / API Key| API
```

## 2. Relational Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ TEAMS : has
    ORGANIZATIONS ||--o{ USERS : employs
    TEAMS ||--o{ USERS : groups
    CONTACTS }o--o{ COMPANIES : "contact_companies (M:N)"
    LEADS }o--|| USERS : owned_by
    OPPORTUNITIES }o--|| COMPANIES : belongs_to
    OPPORTUNITIES }o--|| PIPELINE_STAGES : in_stage
    OPPORTUNITIES ||--o{ OPPORTUNITY_TEAM_MEMBERS : "collaborators (M:N)"
    USERS ||--o{ OPPORTUNITY_TEAM_MEMBERS : collaborates
    AUTOMATION_RULES ||--o{ AUTOMATION_EXECUTIONS : triggers
    AUTOMATION_EXECUTIONS ||--o{ FAILED_JOBS : dead_letters
    CONTACTS ||--o{ CONSENT_RECORDS : tracks
```

## 3. Service & Data-Flow Boundaries

- **Next.js (`apps/web`)**: UI presentation, TanStack Query caching, client-side Zod form feedback, responsive desktop/mobile layouts. Owns zero authoritative business data.
- **Express Core API (`apps/api`)**: System-of-record business logic, JWT issuance/rotation, RBAC, field-level masking, optimistic locking, transactional lead conversion, automation orchestration, webhook verification.
- **FastAPI Intelligence (`services/intelligence`)**: Stateless CPU-bound CSV parsing, normalization, fuzzy duplicate candidate matching, configurable explainable lead scoring, sales velocity, and weighted forecast calculation.
- **PostgreSQL (`database`)**: Authoritative multi-tenant store with foreign keys, `dedup_key` uniqueness, `version` optimistic locks, composite reporting indexes, and immutable `audit_logs`.
- **Redis + BullMQ**: Short-TTL dashboard caching and durable automation job queueing with exponential backoff retries (gracefully falling back to PostgreSQL-backed execution when Redis is not provisioned locally).
