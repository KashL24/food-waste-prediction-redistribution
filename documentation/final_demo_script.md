# Suggested final demonstration (≈10 min)
1. Problem & motivation (`problem_statement.md`).
2. ER diagram + relational schema (`diagrams/er.png`, `data_dictionary.md`); why PostgreSQL + MongoDB (`architecture.md`).
3. In psql: `\d food_donation` (PK/FK/CHECK), `database/ddl_demo.sql` (CREATE/ALTER/DROP), `database/dml_demo.sql`, a few `queries.sql` queries, `EXPLAIN ANALYZE`.
4. `database/tests.sql` – show 17 PASS (constraints, triggers, workflow, expiry).
5. Log in as **donor@example.com** (all demo passwords `Password@123`): register food, generate prediction, edit/withdraw.
6. Log in as **recipient@example.com**: search "rice", filter urgency, request quantity; try to over-request (blocked).
7. Donor accepts → **admin@example.com** assigns agent → **agent@example.com** marks picked up/delivered → show statuses cascade; admin dashboard + audit trail.
8. Show role protection: open /admin as donor (redirected).
9. Show MongoDB documents and `nosql/aggregations.js`.
10. Run `npm test`; show test results. Each member explains their contribution (`team_work_split.md`).
