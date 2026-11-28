# Two-member division of work

## Member A — Prediction and donor module
- PostgreSQL: app_user, donor, food_donation design/implementation; donation queries, indexes, audit trigger.
- MongoDB: prediction_results and prediction_history collections and aggregation.
- ML: dataset sourcing, preprocessing, Random Forest training, evaluation and prediction service.
- Backend: donor/donation/prediction APIs.
- Frontend: landing and donor/prediction pages.

## Member B — Redistribution and recipient module
- PostgreSQL: location, recipient, rescue_request, pickup design/implementation; request queries and transaction workflow.
- MongoDB: donation_events collection and event analysis.
- Backend: recipient, request, matching and pickup APIs.
- Frontend: recipient, pickup and admin pages.

## Joint responsibilities
- ER diagram and relational schema review.
- Authentication, authorization and security.
- Integration testing across both databases.
- Documentation, screenshots, README and presentation.
- Each member commits using their own GitHub account and branch.

Both members must understand and demonstrate the complete database and application.

## Where each member's work lives (for the demo)
- Member A: `database/schema.sql` (app_user, donor, food_donation), `/api/donations`, `/api/predictions`, `ml-service/`, `nosql/` prediction collections, donor page, tests D01–D06/D12–D14.
- Member B: `database/advanced_features.sql` request/pickup triggers & procedures, `/api/requests`, `/api/pickups`, recipient/agent/admin pages, `nosql/aggregations.js`, tests D07–D11/D15–D17.
- Joint: auth (`lib/auth.ts`, `middleware.ts`), ER diagram, docs, `npm test`.
*(Edit names/ownership to match who actually did what, and make sure Git history reflects it.)*
