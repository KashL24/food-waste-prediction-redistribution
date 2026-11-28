# Requirements Compliance Checklist (DBMS Level 3)
Status: ✅ done and verified · ⚠️ needs action from the team (cannot be done by code)

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Unique, meaningful title; not simple CRUD | ✅ | Prediction + expiry-aware redistribution workflow, 4-role state machine, triggers, ML |
| 2 | 2-member team, clear responsibilities | ⚠️ | `team_work_split.md` – **fill in names/GitHub IDs** |
| 3 | SQL + NoSQL (≥2 paradigms) | ✅ | PostgreSQL + MongoDB (vector DB optional – see architecture.md) |
| 4 | ER diagram, relational schema, entities/attrs/PK/FK/constraints; NoSQL model documented | ✅ | `diagrams/er.png`, `PROJECT_REPORT.md` §5, `data_dictionary.md`, `nosql/setup.js` |
| 5 | DDL: CREATE, ALTER, DROP, PK/FK, constraints, indexes, views | ✅ | `schema.sql`, `advanced_features.sql` (ALTER, indexes, views), `ddl_demo.sql` (CREATE/ALTER/DROP) |
| 6 | DML + JOIN, GROUP BY, HAVING, ORDER BY, aggregates, subqueries | ✅ | `queries.sql` (Q1–Q14), `dml_demo.sql`, used live by the API |
| 7 | ≥4 advanced concepts | ✅ | 8 used: transactions, views, stored procedures/functions, triggers, indexing, full-text search, NoSQL aggregation, window functions |
| 8 | Vector search (optional) | — | Not implemented; justified in architecture.md |
| 9 | Next.js UI with forms, tables, search, filters, dashboards | ✅ | 6 pages; screenshots in `screenshots/` |
| 10 | Backend/API layer; no hard-coded credentials; env vars | ✅ | Route Handlers; `.env.example`; `.env.local` git-ignored |
| 11 | Authentication & ≥2 roles | ✅ | 4 roles (Donor, Recipient, Pickup agent, Admin), JWT cookie, middleware + per-API RBAC |
| 12 | Validation & integrity at DB level | ✅ | CHECK/UNIQUE/FK/NOT NULL, triggers; tests D01–D11 |
| 13 | Security: hashed passwords, no plain credentials | ✅ | bcrypt (+CHECK against plain text), httpOnly cookie, parameterised SQL, login throttling, security headers |
| 14 | Documentation set | ✅ | `PROJECT_REPORT.md` (+ other files). ⚠️ add your names/dates/conclusion edits |
| 15 | Git/GitHub, per-member commits, README | ⚠️ | README ✅; **you must push to GitHub with both members' commits** – see README "Git workflow" |
| 16 | Demo content | ✅ | `final_demo_script.md` |
| 17 | Originality | ⚠️ | Team must confirm it is distinct from other teams' work |
| 18 | Beyond CRUD; justified DB choices | ✅ | Workflow engine, ML, triggers; justification table |
