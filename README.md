# ORVANA Clinic — booking website and administration

Arabic clinic booking site, Express API, Neon Postgres, and a role-based staff dashboard.

## Application addresses

- Public website: https://orvana-clinic.pages.dev/
- Admin dashboard: https://orvana-clinic.pages.dev/admin.html
- First account setup: https://orvana-clinic.pages.dev/admin-setup.html
- API service: https://clinic-booking-api-production-128b50ae.up.railway.app
- Active release branch: `main-site-upgrade`
- Backup Pages project: https://clinic-booking-azx.pages.dev/

The addresses above identify the configured targets. They do not, by themselves, confirm that the latest Git commit has reached the live services.

## Current application capabilities

### Public booking site
- Clinic profile, contact details, active doctors, and schedules.
- Fourteen specialty cards with the center/left/right carousel and separate doctor selection.
- Doctor availability based on weekly schedules, existing appointments, and doctor time off.
- Booking form validates Egyptian mobile numbers, visit type, clinic, doctor, future date, and working hours.
- Booking writes are transactional. The database exclusion constraint rejects overlapping bookings.
- The public API has request validation, a request-size limit, rate limiting, security headers, and a CORS allowlist.

### Staff administration
- Neon Auth email/password sign-in, staff session identity, and explicit sign-out.
- Roles: owner, receptionist, and doctor.
- Appointment search by date range and role-limited status changes.
- Doctor cards with owner-only profile editing, fee and slot length, location editing, map preview, account linking, and active/inactive controls.
- Owner-only doctor creation and weekly schedule editing. Schedule updates reject invalid times and overlapping intervals.
- Owner-only staff management for receptionist and doctor accounts.
- First-owner registration is one-time and protected by `OWNER_BOOTSTRAP_TOKEN`.

### Database and startup
- Neon Postgres is the source of truth.
- On startup, the API takes a database advisory lock and applies the checked-in additive migrations before it begins listening.
- Startup fails closed if required doctor-link and location schema is missing.
- `GET /health` checks the process; `GET /health/db` checks database connectivity and required schema.

## Database environments

The Neon project contains separate branches. The `production` branch is the intended production database. The `clinic-db-test-clean` branch contains test staff and synthetic appointment records.

**Do not copy test patient or appointment rows into production, and do not enter real patient data until the release checks below pass.** The production branch has clinic and doctor setup data, but it currently has no staff account, no appointments, and no patients. The test branch contains test-only records.

## Required production service configuration

The Railway API service must be configured to use the production Neon branch. Confirm these values in Railway's environment settings; do not put secrets in GitHub:

- `DATABASE_URL`: pooled connection string for the intended production branch.
- `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL`, `NEON_AUTH_ISSUER`, and `NEON_AUTH_AUDIENCE`: all from that same production branch.
- `OWNER_BOOTSTRAP_TOKEN`: a strong, one-time bootstrap secret, stored only as a Railway secret.
- `CORS_ORIGIN`: the exact public website origin, currently `https://orvana-clinic.pages.dev`.
- `PORT`: supplied by Railway at runtime.

Neon Auth's production branch currently trusts `https://orvana-clinic.pages.dev` and has localhost origins disabled. Its email/password sign-in is enabled. The configured email sender is still Neon shared SMTP; configure a clinic-branded SMTP provider before treating email delivery as a fully branded production feature.

## Release verification checklist

Do not mark the site production-ready until all of these are verified on the live services:

1. The Railway service is deploying this branch and the latest commit, and is using the Neon `production` branch — not a test branch.
2. Railway variables are verified without exposing their secret values.
3. The API health and database-schema health endpoints return healthy responses.
4. The first owner is registered successfully using the bootstrap token; subsequent unapproved signups do not receive staff access.
5. Owner, receptionist, and doctor accounts are tested with synthetic users, including doctor-to-doctor data isolation and blocked role transitions.
6. A synthetic booking is created on an isolated test branch; overlapping booking attempts are confirmed to fail safely.
7. Cloudflare Pages is confirmed to publish the latest front-end commit and its same-origin API proxy reaches the Railway API.
8. A backup/restore plan is configured and a restore drill is documented.
9. Clinic-specific privacy notice, retention policy, contact details, and notification-provider requirements are agreed before real patient records are used.

## Known release limitations

- Live Railway settings, variables, deployment state, and logs still need an authorized Railway project connection with sufficient permissions.
- The production branch currently has no owner/staff account. Owner setup cannot finish until `OWNER_BOOTSTRAP_TOKEN` is configured on the API service.
- The production branch currently has no scheduled Neon snapshots configured.
- No live end-to-end or concurrency booking test has been run against production. Test the booking workflow on an isolated branch only.
- No outbound WhatsApp/SMS appointment-notification provider is currently wired into the booking flow.
- Doctor-specific addresses are not yet populated in production; owners can set them in the dashboard.
- The current `pages.dev` address is a deployment hostname. A clinic-owned custom domain must be selected and configured separately if required.

## Local development and tests

Requirements: Node.js 22 or newer.

```bash
npm install
npm run build
npm test
npm start
```

Use only an isolated Neon test branch for local development and integration tests. Never commit `.env`, database credentials, Auth keys, or bootstrap secrets.
