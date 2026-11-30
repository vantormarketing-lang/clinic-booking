# ORVANA Clinic — booking website and administration

Arabic clinic booking site, Express API, Neon Postgres, and a role-based staff dashboard.

Release review date: 30 November 2026.

## Application addresses

- Public website: https://orvana-clinic.pages.dev/
- Admin dashboard: https://orvana-clinic.pages.dev/admin.html
- First owner setup: https://orvana-clinic.pages.dev/admin-setup.html
- API service: https://clinic-booking-api-production-128b50ae.up.railway.app
- Source branch: `main-site-upgrade`
- Backup Pages project: https://clinic-booking-azx.pages.dev/

The `pages.dev` host is a deployment address. A clinic-owned custom domain has not been attached.

## Verified capabilities

### Public booking site
- Specialty cards are generated from active doctors configured in Neon; patients select a specialty, doctor, working date, and available time.
- The public booking page reads clinic, doctor, schedule, and busy-slot data from the same Railway API and Neon production database used by administration.
- Booking validation for clinic, active doctor, Egyptian mobile format, future dates, visit type, and scheduled working hours.
- Transactional booking writes and a database exclusion constraint that rejects overlapping appointments.
- High-contrast name/mobile inputs and dark, readable visit-type dropdown options.
- Public request validation, request-size limit, rate limiting, security headers, and CORS allowlist.

### Staff administration
- Neon Auth email/password login and sign-out.
- Staff roles: owner, receptionist, and doctor.
- Appointment search by date range and role-limited status changes.
- Owner-only doctor creation and profile updates, including specialty, fee, visit length, location, and active/inactive state.
- Owner-only weekly schedule management. Invalid intervals and overlaps are rejected.
- Doctor-to-account association and doctor-specific appointment scoping.
- Owner-only receptionist/doctor staff provisioning and team management.
- First-owner bootstrap is protected by a one-time environment secret; once an owner exists, the bootstrap route refuses further use.

### Runtime and database security
- Neon Postgres production branch is used by the Railway API.
- Production schema migrations have been applied after a manual snapshot.
- The API startup checks required schema and fails closed if it is missing; runtime startup no longer runs DDL.
- Railway uses a pooled Neon connection with certificate verification.
- API database access uses the limited `orvana_api_runtime` role: read/write on application tables, and only the needed `id`, `name`, and `email` columns from `neon_auth.user`. It cannot create database objects or read Neon Auth account tables.
- Neon Auth JWT verification checks EdDSA signatures and validates both issuer and audience against the Auth origin.
- Neon Auth trusts `https://orvana-clinic.pages.dev`; localhost origins are disabled.
- `GET /health` checks the process; `GET /health/db` checks database connectivity and required schema.

## Current deployment state

- GitHub CI for the current booking-form contrast commit passed TypeScript build, tests, and production Docker image build.
- Cloudflare Pages checks for `orvana-clinic` and the backup `clinic-booking` completed successfully for that commit.
- Railway API deployment on `main-site-upgrade` completed successfully; the runtime reported the required schema present and the Railway `/health/db` health check passed. One replica is online with no active warning or critical notifications.
- Historical failed deployment attempts remain in Railway's recent-failure window, but the active deployment is healthy.

The deployment source is connected to `main-site-upgrade`. A fresh Railway deployment may be triggered when the backend changes; a static-only booking-form styling update is served by Cloudflare Pages.

## Database environments and records

The Neon project has a `production` branch and isolated test branches.

**Production branch facts at the release review:**
- One clinic record (`demo-clinic`, displayed as `عيادة النور`).
- Two active doctors.
- Nine weekly schedule intervals.
- One owner account is registered; receptionist and doctor staff accounts have not been added yet.
- Zero doctor-account links, appointments, and patients.
- Doctor-specific addresses are not populated.

The `clinic-db-test-clean` branch contains synthetic staff/appointment test records. Never copy its patient or appointment rows into production.

A synthetic booking-overlap test was run on the isolated test branch. The first appointment was accepted, an overlapping attempt was rejected by the database constraint, and the temporary patient/appointment records were removed. No test booking or patient was added to production.

## Backups

A manual Neon snapshot named `ORVANA pre-release backup 2026-11-30` was created for the production branch before schema changes. It expires on 30 December 2026.

Automatic snapshot scheduling is currently unavailable for this Neon project, so a recurring backup schedule has not been configured. Keep this manual snapshot until a replacement backup/restore process is arranged.

## First owner setup

The production branch currently has no staff account. The Railway service has the one-time `OWNER_BOOTSTRAP_TOKEN` configured.

To activate the owner account:
1. Open https://orvana-clinic.pages.dev/admin-setup.html
2. Create the clinic owner's email/password account.
3. Enter the one-time bootstrap token supplied with the handoff.
4. Sign in at https://orvana-clinic.pages.dev/admin.html

Do not put the bootstrap token in GitHub or send it to staff. After the first owner is created, the API's first-owner route is locked by the staff-count check. The owner can then add reception and doctor accounts from the team area.

Neon Auth currently uses the shared Neon email sender. A clinic-branded SMTP provider is not configured.

## Final clinic-specific items before real patient records

The technical schema and booking constraints are in place. Before real patient records are used, these clinic-owned details still need confirmation:
- Verify the clinic phone and WhatsApp contact values before displaying them to patients.
- Add each doctor's actual clinic address/location in the owner dashboard.
- Confirm the clinic's final public domain if it will not use the `pages.dev` address.
- Approve a patient privacy notice and data-retention policy appropriate to the clinic.
- Choose a WhatsApp/SMS/email notification provider and configure its credentials before promising automatic appointment reminders.
- Test the owner, receptionist, and doctor workflows with synthetic accounts before staff begin using real patient records.

Do not add real patient information until the first owner is created, the clinic contacts and doctor locations are confirmed, and the clinic approves its privacy and retention terms.

## Local development and tests

Requirements: Node.js 22 or newer.

```bash
npm install
npm run build
npm test
npm start
```

Use an isolated Neon test branch for local development and integration tests. Never commit `.env`, database credentials, Auth keys, or bootstrap secrets.
