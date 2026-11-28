# Food Waste Prediction & Redistribution System – Project Report
*DBMS Experiential Learning – Level 3.* Team: **[Member A name, USN] · [Member B name, USN]** · Section: **[ ]** · Guide: Dr. Nagasundari S

## 1. Problem statement, objectives, scope
See `problem_statement.md`. Surplus food from restaurants/hostels/stores often expires before reaching shelters. The system lets donors list food with an expiry time, ranks it by urgency, lets recipients request quantities, and manages acceptance, pickup and delivery, while an ML model forecasts each donor's likely surplus.

## 2. Functional requirements
See `functional_requirements.md` (FR-01 … FR-19) and the compliance table in `requirements_checklist.md`.

## 3. Technology & database choice
Next.js 14 (UI + API route handlers), PostgreSQL 15+, MongoDB 6+, FastAPI + scikit-learn. Justification per data type is in `architecture.md`.

## 4. System architecture
![architecture](diagrams/architecture.png)

## 5. Database design
### 5.1 ER diagram
![ER](diagrams/er.png)
Relationships: APP_USER 1–0..1 DONOR / RECIPIENT (profile tables); LOCATION 1–N DONOR/RECIPIENT; DONOR 1–N FOOD_DONATION; FOOD_DONATION 1–N RESCUE_REQUEST; RECIPIENT 1–N RESCUE_REQUEST; RESCUE_REQUEST 1–0..1 PICKUP; APP_USER (agent) 1–N PICKUP; FOOD_DONATION 1–N DONATION_STATUS_AUDIT (maintained by trigger).

### 5.2 Relational schema (PK underlined as **bold**, FK → )
- **app_user**(**user_id**, name, email UNIQUE, password_hash, phone, role, created_at)
- **location**(**location_id**, address, city, pincode, latitude, longitude)
- **donor**(**donor_id**, user_id→app_user UNIQUE, location_id→location, organization_name, donor_type)
- **recipient**(**recipient_id**, user_id→app_user UNIQUE, location_id→location, organization_name, recipient_type, required_capacity)
- **food_donation**(**donation_id**, donor_id→donor, food_name, food_category, description, quantity, unit, prepared_at, expiry_at, status, created_at, search_vector)
- **rescue_request**(**request_id**, recipient_id→recipient, donation_id→food_donation, requested_quantity, request_date, priority, status, responded_at, note)
- **pickup**(**pickup_id**, request_id→rescue_request UNIQUE, agent_user_id→app_user, pickup_time, delivery_time, status)
- **donation_status_audit**(**audit_id**, donation_id, old_status, new_status, changed_at)

Normalisation: all tables are in 3NF (profile data separated from identity; location separated; no transitive dependencies). The audit table intentionally has no FK so history survives deletion of a donation.
Full column/constraint detail: `data_dictionary.md`.

### 5.3 NoSQL data model
Collections, documents, validators and indexes: `data_dictionary.md` and `nosql/setup.js`. Retrieval is by indexed donor_id/time and by aggregation pipelines (`nosql/aggregations.js`).

## 6. Implementation
| File | Content |
|---|---|
| `database/schema.sql` | CREATE TABLE with PK, FK (ON DELETE rules), UNIQUE, CHECK, DEFAULT |
| `database/advanced_features.sql` | ALTER TABLE, indexes, generated tsvector + GIN, views, functions, triggers, stored procedures |
| `database/ddl_demo.sql` | CREATE / ALTER (add/rename/default/constraint/drop column) / DROP INDEX / DROP TABLE |
| `database/dml_demo.sql` | INSERT / UPDATE / DELETE / SELECT (rolled back) |
| `database/queries.sql` | Q1–Q14 important queries |
| `database/sample_data.sql` | demo users (bcrypt via pgcrypto), donations, request |
| `database/tests.sql` | 17 database tests |

**Advanced concepts demonstrated (≥4 required, 8 shown):** (1) transactions with row locks (`withTx`, trigger `FOR UPDATE`); (2) views; (3) stored procedures/functions; (4) triggers (audit, capacity guard, role consistency, pickup cascade); (5) indexing (B-tree, composite, GIN) with EXPLAIN ANALYZE; (6) full-text search; (7) MongoDB aggregation pipelines; (8) window functions (RANK).

## 7. Important queries
See `database/queries.sql`. Examples: urgency CASE ordering (Q8), HAVING (Q4), NOT EXISTS subquery (Q7), full-text rank (Q10), RANK() window (Q11), conditional aggregate FILTER (Q12), calls to `sp_review_request` / `sp_assign_pickup` / `sp_expire_overdue` (Q13).

## 8. Security & integrity
bcrypt password hashes (DB CHECK rejects plaintext-length values); signed httpOnly SameSite cookie (8 h); middleware + per-endpoint role checks; ownership checks (donor can only review own donations, agent only own pickups); parameterised SQL everywhere; generic error messages; login throttling; security headers; secrets only in `.env.local`; DB-level validation (CHECK/UNIQUE/FK/triggers) independent of the app.

## 9. Application screenshots
| | |
|---|---|
| Home | ![](screenshots/01_home.png) |
| Login | ![](screenshots/02_login.png) |
| Register | ![](screenshots/03_register.png) |
| Donor dashboard | ![](screenshots/04_donor_dashboard.png) |
| Recipient (full-text search) | ![](screenshots/05_recipient_search.png) |
| Pickup agent | ![](screenshots/06_agent_pickups.png) |
| Admin dashboard | ![](screenshots/07_admin_dashboard.png) |

*(MongoDB panels show "not reachable" in these screenshots because no MongoDB server was available when they were captured – replace 07 with a screenshot from your machine.)*

## 10. Testing
Summary in `test_plan.md`; raw output `test_results.txt`: 17/17 DB tests, 14/14 API tests pass; ML MAE 2.58 kg vs baseline 5.08 (synthetic data).

## 11. Conclusion and future enhancements
The system shows how relational integrity (PostgreSQL), flexible analytics storage (MongoDB) and ML forecasting combine in a working web application with role-based workflows. Future work: pgvector semantic matching of recipient needs to donations, distance/route-aware matching, real donor data for the ML model, email/SMS notifications, persistent rate limiting and HTTPS deployment, CI pipeline.
