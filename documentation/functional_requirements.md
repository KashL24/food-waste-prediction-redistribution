# Functional Requirements
- FR-01: The system shall allow users to register with a role.
- FR-02: Donors shall create food donation records.
- FR-03: The system shall validate positive quantity and valid preparation/expiry times.
- FR-04: The system shall list only available, unexpired donations.
- FR-05: Recipients shall search and view available donations.
- FR-06: Recipients shall submit requests for a quantity.
- FR-07: The system shall prevent aggregate active requests from exceeding donation quantity.
- FR-08: The system shall calculate expiry urgency.
- FR-09: The system shall generate predicted surplus estimates for donors.
- FR-10: The system shall store prediction outputs in MongoDB.
- FR-11: Pickup agents shall be assigned to accepted requests.
- FR-12: Pickup status shall be trackable.
- FR-13: Administrators shall view donation and redistribution metrics.
- FR-14: The system shall maintain donation status audit events.
- FR-15: Users shall log in; access to pages and APIs shall depend on role (Donor, Recipient, Pickup agent, Admin).
- FR-16: Donors shall accept/reject requests, edit or withdraw their donations.
- FR-17: Recipients shall filter by keyword (full-text), category and urgency, and cancel requests.
- FR-18: Delivery shall automatically mark the request FULFILLED and the donation DISTRIBUTED.
- FR-19: Admins shall run an expiry sweep that expires donations and cancels their open requests.

# Non-functional Requirements
- Security: credentials are stored in environment variables; passwords must be hashed.
- Integrity: database constraints and transactions protect records.
- Performance: indexes support common expiry/status searches.
- Usability: role-specific pages expose relevant workflows.
- Maintainability: frontend, database scripts and ML service are separated.
- Reliability: failed request transactions roll back.
- FR-20: Admins shall create pickup-agent accounts from the admin dashboard (agents cannot self-register).
