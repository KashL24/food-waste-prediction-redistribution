# System Architecture
![Architecture](diagrams/architecture.png)

1. **Browser** – Next.js (App Router) pages: login, register, donor, recipient, agent, admin.
2. **Next.js middleware** – verifies the signed JWT cookie and blocks pages of other roles.
3. **Route Handlers (`/api/*`)** – the backend/API layer. Each handler re-checks the role (RBAC), validates input, uses parameterised SQL and transactions, and maps DB errors to safe messages.
4. **PostgreSQL** – transactional source of truth (users, donations, requests, pickups) with constraints, indexes, views, triggers, stored procedures, full-text search.
5. **MongoDB** – flexible, append-heavy documents: event log, prediction outputs, prediction-vs-actual history, queried with aggregation pipelines.
6. **FastAPI ML service** – Random Forest regressor predicting a donor's surplus (kg) from day of week, month, category, 90-day average and last-7-day average (the last two are computed from PostgreSQL).

Configuration (DB URLs, JWT secret, ML URL) comes only from environment variables (`frontend/.env.local`).

## Database choice and justification
| Data | Database | Why |
|---|---|---|
| Users, donations, requests, pickups | **PostgreSQL** | Strongly related, must be consistent: foreign keys, CHECKs, ACID transactions and row locks stop two recipients taking the same food; triggers/procedures enforce workflow; full-text search covers keyword lookup. |
| Event log, prediction outputs, prediction history | **MongoDB** | Schema varies by event type, write-heavy append-only data, no joins needed, ideal for aggregation pipelines and TTL expiry; keeps analytics load off the transactional DB. |
| Vector database | **Not used (deliberate)** | Requirement 8 is optional. Food listings are short structured text; PostgreSQL full-text search with weighted tsvector is sufficient and avoids adding a technology only for demonstration (Req. 18). Semantic matching with pgvector is listed as future work. |
