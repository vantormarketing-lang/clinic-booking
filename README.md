# Clinic Booking — Main-site upgrade workstream

This repository contains an Arabic clinic appointment-booking web app, Express API, and Neon Postgres schema.

## Current deployment
- Railway service: `clinic-booking-api`
- Test deployment URL: https://clinic-booking-api-production-128b50ae.up.railway.app
- Railway service is currently online; this deployment is separate from the development branch and has not been updated with the new admin UI.
- Development branch: `main-site-upgrade`
- Backup branch: `backup-neon-backend-bootstrap-20261128`
- Development changes use an isolated Neon test branch only.

## App/API capabilities
- Public clinic profile, active doctors, schedules, busy slots, and booking endpoint.
- Booking validates clinic, doctor, future time, schedule alignment and doctor time-off; database exclusion constraint prevents overlapping appointments.
- Staff API uses Neon Auth JWT/JWKS and clinic staff membership.
- Staff appointment listing and status changes; doctor active toggle is owner-only.
- Public rate limiting, Zod validation, Helmet, CORS allowlist, bounded request payloads, health endpoints.
- Arabic public booking page served from `public/index.html`.
- Initial staff dashboard UI served from `public/admin.html`: staff identity endpoint, date-filtered appointment list, role-checked status changes, doctor list, owner-only doctor activation, and owner-only Neon Auth user-ID-to-doctor linking (requires the target staff member already be registered as `doctor`).
- Admin UI uses Neon Auth email/password client login; token is held in memory only and cleared at logout. Auth URL must be configured per environment.

## Known release gaps (not production-ready yet)
- Neon Auth base URL and JWKS issuer/audience must be configured for the deployment. Staff accounts must be provisioned in Neon Auth and mapped in the clinic staff table
- Full doctor dashboard UX is not implemented yet. The API and owner dashboard now support linked doctor-scoped appointments/status and staff doctor-account linking; test linking with a synthetic doctor account before any production setup.
- Automated disposable-database integration and concurrency tests are still needed.
- Audit trail for management changes, idempotency-key behavior, and end-to-end auth verification remain incomplete.
- Confirm clinic timezone behavior, privacy retention, backup/restore drills, observability, secrets, and final domain before production.
- The test database has seed/test records. Do not enter real patient data.

## Setup
1. Node 22+.
2. Copy `.env.example` to `.env` and use only an isolated test database branch.
3. Configure `DATABASE_URL`, `DATABASE_SSL`, `CORS_ORIGIN`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `NEON_AUTH_ISSUER`, and `NEON_AUTH_AUDIENCE` in local/Railway secret settings. Never commit secrets.
4. `npm install`, `npm run build`, `npm test`, `npm start`.

## Migrations
SQL migrations under `migrations/` are additive where possible. Review them and run against an isolated Neon branch first. Do not run migrations on production without a backup, review, and explicit release approval.

## Health endpoints
- `GET /health`: process check
- `GET /health/db`: database connectivity

## Release process
1. Back up production database and test restore.
2. Review migrations and run them against an isolated Neon branch.
3. Run CI, integration, auth, and concurrency tests.
4. Configure proper auth, staff account/doctor association, CORS, domain, backup policy, and monitoring.
5. Do not promote or switch Railway to production data until all blockers above are verified and explicitly approved.
