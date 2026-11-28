# Test Plan and Results
Full raw output: `test_results.txt`. Run date: 15 Nov 2026 (PostgreSQL 16, Node 22, Python 3.13).

## Database tests – `psql -d food_rescue -f database/tests.sql` → 17/17 PASS
| ID | Scenario | Result |
|---|---|---|
| D01 | negative quantity rejected (CHECK) | PASS |
| D02 | expiry before preparation rejected | PASS |
| D03 | duplicate email rejected (UNIQUE) | PASS |
| D04 | malformed email rejected | PASS |
| D05 | plain-text password rejected | PASS |
| D06 | invalid role rejected | PASS |
| D07 | request for missing donation rejected | PASS |
| D08 | over-booking blocked by trigger | PASS |
| D09 | donor profile for non-DONOR rejected | PASS |
| D10 | pickup agent must be PICKUP_AGENT | PASS |
| D11 | latitude out of range rejected | PASS |
| D12 | status change writes audit row | PASS |
| D13 | expiry-priority function buckets | PASS |
| D14 | full-text search | PASS |
| D15 | delivery cascades to FULFILLED/DISTRIBUTED | PASS |
| D16 | expiry sweep | PASS |
| D17 | views and indexes exist | PASS |

## End-to-end API tests – `cd frontend && npm test` → 15/15 PASS
Login for all roles/wrong password (A1), 401 unauthenticated (A2), 403 wrong role (A3), page redirect protection (A4), registration validation/duplicate (A5), donation validation (A6), full-text search + filters (A7), over-booking and **5 concurrent requests → exactly 1 accepted** (A8), donor review ownership (A9), assign → pickup → delivery cascade (A10), edit/withdraw (A11), analytics (A12), admin-only sweep (A13), ML prediction (A14), admin creates pickup agents / public register cannot (A15).

## ML evaluation (synthetic data, 10,950 rows, 80/20 split)
Random Forest MAE 2.58 kg, RMSE 3.21, R² 0.73 vs mean-baseline MAE 5.08. *Synthetic data – do not present as real-world accuracy.*

## Not covered by the automated run
MongoDB-backed features (event log, prediction history, admin aggregations) were not executed in the build sandbox because no MongoDB server was available; the code degrades gracefully when it is unreachable. **Run `mongosh nosql/aggregations.js` and open the Admin page on your machine and add a screenshot.**
