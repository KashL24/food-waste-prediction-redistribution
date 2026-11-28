# Food Waste Prediction & Redistribution Platform

A full-stack food rescue platform that connects donors, recipients, pickup agents and administrators, combining transactional database workflows with machine learning-based surplus forecasting.

**Next.js · TypeScript · PostgreSQL · MongoDB · Python · FastAPI · scikit-learn**

![Application home](documentation/screenshots/01_home.png)

## Features

- **Donor:** Create and manage food listings, review requests and forecast surplus food.
- **Recipient:** Search available donations using PostgreSQL full-text search, filter listings and request food.
- **Pickup agent:** Track assigned pickups and update delivery status.
- **Admin:** Assign agents, manage expiry and inspect analytics and audit records.
- **Database integrity:** Constraints, triggers, stored procedures, transactions and row-level locks prevent overbooking and enforce workflow transitions.
- **Authentication:** Role-based access, bcrypt password hashing and signed HTTP-only cookies.
- **Machine learning:** Random Forest regression predicts surplus kilograms; MongoDB stores prediction history and event logs.

## Architecture

![System architecture](documentation/diagrams/architecture.png)

PostgreSQL is the transactional source of truth. Next.js route handlers coordinate the workflow and call a separate FastAPI prediction service. MongoDB supports event and prediction analytics; event logging is best-effort.

[Architecture details](documentation/architecture.md) · [ER diagram](documentation/diagrams/er.png) · [Data dictionary](documentation/data_dictionary.md)

## Application screenshots

| Donor dashboard | Recipient search |
| --- | --- |
| ![Donor](documentation/screenshots/04_donor_dashboard.png) | ![Recipient](documentation/screenshots/05_recipient_search.png) |
| **Pickup agent** | **Admin dashboard** |
| ![Agent](documentation/screenshots/06_agent_pickups.png) | ![Admin](documentation/screenshots/07_admin_dashboard.png) |

[Login](documentation/screenshots/02_login.png) · [Registration](documentation/screenshots/03_register.png)

## Recorded evaluation

| Measure | Recorded result |
| --- | ---: |
| PostgreSQL tests | 17/17 passed |
| API tests (latest recorded rerun) | 15/15 passed |
| Synthetic dataset | 10,950 rows |
| Random Forest MAE | 2.578 kg |
| Mean-predictor baseline MAE | 5.083 kg |
| Random Forest RMSE | 3.213 kg |
| Random Forest R² | 0.725 |

Source: [original test report](documentation/test_results.txt). These are previously recorded results, not a new verification run. MongoDB was unavailable in the recorded test environment. The ML results use synthetic demonstration data and do not establish real-world forecasting accuracy.

## Repository structure

```text
frontend/       Next.js pages, API routes, authentication and API tests
database/       PostgreSQL schema, constraints, triggers, queries and tests
nosql/          MongoDB collections, validators, indexes and aggregations
ml-service/     FastAPI prediction service, synthetic data generator and training
documentation/  Architecture, ER diagram, report, screenshots and test evidence
```

## Prerequisites
Node.js 20+, PostgreSQL 15+ (with the standard `pgcrypto` extension – included in normal installs), MongoDB 6+ (+ `mongosh`), Python 3.10+.

## Run it (4 terminals)

### 1. PostgreSQL
```bash
createdb -U postgres food_rescue            # or: psql -U postgres -c "CREATE DATABASE food_rescue;"
psql -U postgres -d food_rescue -f database/schema.sql
psql -U postgres -d food_rescue -f database/advanced_features.sql
psql -U postgres -d food_rescue -f database/sample_data.sql
psql -U postgres -d food_rescue -f database/tests.sql      # optional: 17 DB tests, all should say PASS
```
### 2. MongoDB
Start `mongod`, then:
```bash
mongosh "mongodb://localhost:27017" nosql/setup.js
```
### 3. ML service
```bash
cd ml-service
python3 -m venv .venv
# Windows: .venv\Scripts\activate      macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python generate_demo_data.py
python train.py
uvicorn app:app --port 8000
```
### 4. Web app
```bash
cd frontend
npm ci
cp .env.example .env.local        # Windows: copy .env.example .env.local
```
Edit `.env.local`: set your PostgreSQL password in `DATABASE_URL`, and set `JWT_SECRET` to a long random string:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
```bash
npm run dev          # open http://localhost:3000
```

## Demo logins (password for all: `Password@123`)
| Role | Email |
|---|---|
| Donor | donor@example.com, donor2@example.com |
| Recipient | recipient@example.com, recipient2@example.com |
| Pickup agent | agent@example.com (more agents: log in as admin → *Pickup agents → Add pickup agent*) |
| Admin | admin@example.com |

Suggested flow: donor lists food → recipient searches & requests → donor accepts → admin assigns agent → agent picks up & delivers → admin dashboard. Full script: `documentation/final_demo_script.md`.

## Tests
```bash
psql -U postgres -d food_rescue -f database/tests.sql     # database tests
cd frontend && npm test                                   # 15 API tests (needs app + ML service running; MongoDB optional)
```
Results from the last run: `documentation/test_results.txt`. Production check: `npm run build`.

## Troubleshooting
- *"JWT_SECRET must be set"* → fill it in `.env.local`, restart `npm run dev`.
- *Login fails for demo users* → re-run `sample_data.sql` (needs `pgcrypto`; run `CREATE EXTENSION pgcrypto;` as superuser).
- *Prediction unavailable* → start the ML service and run `train.py`.
- *MongoDB panels empty* → start mongod and run `nosql/setup.js`; the app still works without it.
- *"Rejected by database integrity rules" when accepting a request* → time-zone mismatch in an older database. Rebuild the database with the latest `schema.sql` (it sets the database time zone to UTC).
- The ML model is trained on **synthetic** data; say so in your report/demo.

## Security and deployment

This is a local academic demonstration, not a production deployment. Demo accounts and passwords are intentionally public; never reuse them in a deployed system. Keep real credentials in ignored environment files. Review dependencies and security configuration before any public deployment.

## Documentation and collaboration

- [Project report](documentation/PROJECT_REPORT.md)
- [Demo walkthrough](documentation/final_demo_script.md)
- [Test plan](documentation/test_plan.md)
- [Team contribution plan](documentation/team_work_split.md)

Developed as a collaborative DBMS project. The contribution plan is retained for transparency; actual contributions should be reflected in Git history and credited by the team.
