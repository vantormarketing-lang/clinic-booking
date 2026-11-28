# Clinic Booking — Main-site upgrade workstream

This repository contains an Arabic clinic appointment-booking web app, Express API, and Neon Postgres schema.

## Current deployment
- Railway service: `clinic-booking-api`
- Working test deployment: https://clinic-booking-api-production-128b50ae.up.railway.app
- Deployment uses the isolated Neon test branch. Do not treat this as production.
- Development branch: `main-site-upgrade`
- Backup branch: `backup-neon-backend-bootstrap-20261128`

## Current app/API capabilities
- Public clinic profile, active doctors, schedules, busy slots, and booking endpoint.
- Booking checks clinic, doctor, time in future, schedule alignment and time-off; database exclusion constraint prevents concurrent overlap.
- Staff API uses Neon Auth JWT/JWKS and clinic staff membership.
- Staff appointment listing and status changes; doctor active toggle is owner-only.
- Public rate limiting, Zod validation, Helmet, CORS allowlist, bounded request payloads, health endpoints.
- Static booking page served from `public/`.

## Known release gaps (must not be described as complete)
- Staff sign-in frontend and onboarding are not implemented.
- Admin/reception/doctor dashboards are not implemented; staff endpoints only.
- Doctor-to-staff account association is not implemented. Doctor role must not be granted broad clinic-wide appointment access.
- Automated integration and concurrency tests against a disposable database are still needed.
- Confirm clinic timezone behavior, privacy retention, backup/restore drills, observability, secrets and final domain before production.
- The test database currently contains seeded/test records. Never use real patient information in this environment.

## Setup
1. Node 22+.
2. Copy `.env.example` to `.env` and use only a test database branch.
3. Configure `DATABASE_URL`, `DATABASE_SSL`, `CORS_ORIGIN`, `NEON_AUTH_JWKS_URL`, `NEON_AUTH_ISSUER`, and `NEON_AUTH_AUDIENCE` in local/Railway secret settings. Never commit secrets.
4. `npm install`, `npm run build`, `npm test`, `npm start`.

## Migrations
SQL migrations under `migrations/` are additive where possible. Review them and run against an isolated Neon branch first. Do not run migrations on production without a backup, review, and explicit release approval.

## Health endpoints
- `GET /health`: process check
- `GET /health/db`: database connectivity

## Release process
1. Back up production database and test restore.
2. Review migrations and run them against an isolated Neon branch.
3. Run CI and integration/concurrency tests.
4. Configure auth, staff account/doctor association, CORS, domain, backup policy and monitoring.
5. Do not promote or switch Railway to production data until all blockers above are verified and explicitly approved.
