# Data Dictionary

## PostgreSQL (source of truth)
**app_user** – identity and role
| Column | Type | Constraints |
|---|---|---|
| user_id | SERIAL | PK |
| name | VARCHAR(120) | NOT NULL, non-blank |
| email | VARCHAR(255) | NOT NULL, UNIQUE, regex CHECK |
| password_hash | TEXT | NOT NULL, bcrypt (length ≥ 50 CHECK, never plain text) |
| phone | VARCHAR(20) | CHECK digits/+()- 7–20 |
| role | VARCHAR(20) | CHECK IN (DONOR, RECIPIENT, PICKUP_AGENT, ADMIN) |
| created_at | TIMESTAMP | DEFAULT now |

**location** – location_id PK; address, city NOT NULL; pincode; latitude CHECK −90..90; longitude CHECK −180..180.

**donor** – donor_id PK; user_id FK→app_user UNIQUE (ON DELETE CASCADE); location_id FK→location (SET NULL); organization_name; donor_type CHECK list. Trigger: user must have role DONOR.

**recipient** – recipient_id PK; user_id FK→app_user UNIQUE; location_id FK; organization_name; recipient_type CHECK list; required_capacity ≥ 0. Trigger: user must have role RECIPIENT.

**food_donation** – donation_id PK; donor_id FK→donor; food_name; food_category CHECK list; description (added by ALTER); quantity > 0; unit; prepared_at; expiry_at (CHECK expiry_at > prepared_at); status CHECK (AVAILABLE, RESERVED, DISTRIBUTED, EXPIRED, CANCELLED); created_at; search_vector (generated tsvector, GIN index).

**rescue_request** – request_id PK; recipient_id FK; donation_id FK; requested_quantity > 0; request_date; priority CHECK (set by trigger from expiry urgency); status CHECK (PENDING, ACCEPTED, REJECTED, CANCELLED, FULFILLED); responded_at, note (ALTER). Trigger prevents over-booking.

**pickup** – pickup_id PK; request_id FK UNIQUE (1 pickup per request); agent_user_id FK→app_user (trigger: must be PICKUP_AGENT); pickup_time; delivery_time (CHECK ≥ pickup_time); status CHECK (ASSIGNED, PICKED_UP, DELIVERED, FAILED).

**donation_status_audit** – audit_id BIGSERIAL PK; donation_id; old_status; new_status; changed_at. Filled only by trigger.

### Views, functions, procedures, triggers
| Object | Purpose |
|---|---|
| donor_donation_summary (view) | donations & kg per donor |
| v_available_donations (view) | unexpired AVAILABLE food + urgency + remaining kg + search vector |
| v_request_details (view) | request ⨝ recipient ⨝ donation ⨝ donor ⟕ pickup |
| calculate_expiry_priority(ts) | CRITICAL ≤2h, HIGH ≤6h, MEDIUM ≤24h, else LOW |
| remaining_quantity(donation_id) | unrequested kg |
| sp_review_request(req, donor_user, decision) | donor ACCEPT/REJECT (ownership + state checks) |
| sp_assign_pickup(req, agent) | admin assigns agent to ACCEPTED request |
| sp_expire_overdue() | expire overdue donations, cancel their open requests |
| trg_donation_status_audit | audit every status change |
| trg_request_capacity | lock donation row, reject expired/over-booked requests, set priority |
| trg_pickup_times / trg_pickup_delivered | set timestamps; DELIVERED ⇒ request FULFILLED, donation DISTRIBUTED when fully delivered |
| trg_donor_role / trg_recipient_role / trg_pickup_agent_role | role consistency of profile rows |

## MongoDB (`food_waste_nosql`)
| Collection | Document shape | Indexes |
|---|---|---|
| donation_events | {donation_id, request_id?, pickup_id?, event_type, actor_id, quantity_kg?, category?, timestamp} | (donation_id, timestamp desc), event_type, TTL 1 year on timestamp |
| prediction_results | {donor_id, food_category, predicted_surplus_kg, model_name, model_version, features{…}, created_at, evaluated?} | (donor_id, created_at desc) |
| prediction_history | {donor_id, predicted_quantity, actual_quantity, absolute_error, model_version, created_at} | (donor_id, created_at desc) |

All three have `$jsonSchema` validators (nosql/setup.js).
