# ORVANA Clinic — booking website and administration

Arabic clinic booking site, Express API, Neon Postgres, and a role-based staff dashboard.

Release review date: 30 November 2026.

## Application addresses

- Public website: https://orvana-clinic.pages.dev/
- Admin dashboard: https://orvana-clinic.pages.dev/admin.html
- Staff account signup: https://orvana-clinic.pages.dev/admin-setup.html
- API service: https://clinic-booking-api-production-128b50ae.up.railway.app
- Source branch: `main-site-upgrade`
- Backup Pages project: https://clinic-booking-azx.pages.dev/

The `pages.dev` host is a deployment address. A clinic-owned custom domain has not been attached.

## Verified capabilities

### Public booking site
- Specialty cards are generated from active doctors configured in Neon; patients select a specialty, doctor, working date, and available time.
- The public booking page reads clinic, doctor, schedule, and busy-slot data from the same Railway API and Neon production database used by administration.
- Available days and appointment times are calculated using the clinic's configured timezone, not the visitor's computer timezone.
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
- Owner-only receptionist/doctor staff provisioning. Employees create a Neon Auth account first from the staff signup page; the owner then assigns receptionist access or links a doctor account to the correct doctor profile.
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

- The last independently confirmed successful GitHub build, production Docker build, and Cloudflare Pages production check in this project history were for commit `451db6ad27fa2b99cb5219deccfc95fecd6f92de`.
- The branch has since received further frontend changes to connect the designed public booking page to the Railway API, load specialties from active doctors, and calculate available slots using the clinic timezone. The automated deployment status for these newer commits has not yet been independently confirmed.
- Railway's API was previously deployed successfully with its database schema health check passing. The current live deployment status should be confirmed in Railway before relying on a new API/backend release.
- The API backend was not changed in the latest public-page and team-onboarding updates. Those updates are frontend/static changes and are expected to deploy through the connected Cloudflare Pages branch.

Do not treat a source-branch commit as live until the corresponding Cloudflare Pages deployment completes successfully. Use an isolated Neon test branch for booking integration tests, never production patient records.

## Database environments and records

The Neon project has a `production` branch and isolated test branches.

**Production branch facts at the release review:**
- One clinic record (`demo-clinic`, displayed as `عيادة النور`).
- Two active doctors.
- Nine weekly schedule intervals.
- One owner account is registered; no receptionist or doctor staff accounts have been added yet.
- Zero doctor-account links, appointments, and patients.
- Doctor-specific addresses are not populated.

The `clinic-db-test-clean` branch contains synthetic staff/appointment test records. Never copy its patient or appointment rows into production.

A synthetic booking-overlap test was run on the isolated test branch. The first appointment was accepted, an overlapping attempt was rejected by the database constraint, and the temporary patient/appointment records were removed. No test booking or patient was added to production.

## Backups

A manual Neon snapshot named `ORVANA pre-release backup 2026-11-30` was created for the production branch before schema changes. It expires on 30 December 2026.

Automatic snapshot scheduling is currently unavailable for this Neon project, so a recurring backup schedule has not been configured. Keep this manual snapshot until a replacement backup/restore process is arranged.

## Staff account setup

The first owner account is already registered in the production database. Sign in at https://orvana-clinic.pages.dev/admin.html. Do not run the first-owner bootstrap flow again.

To add an employee:
1. The employee creates a Neon Auth email/password account at https://orvana-clinic.pages.dev/admin-setup.html.
2. The employee gives the owner the same email address used for signup.
3. The owner opens the **الفريق** section in the admin dashboard and adds that email as receptionist, or selects the matching doctor profile when adding a doctor account.

The team API only assigns roles to accounts that already exist in Neon Auth. It does not create or invite accounts itself. Neon Auth currently uses the shared Neon email sender; a clinic-branded SMTP provider is not configured.

## Final clinic-specific items before real patient records

The technical schema and booking constraints are in place. Before real patient records are used, these clinic-owned details still need confirmation:
- Verify the clinic phone and WhatsApp contact values before displaying them to patients.
- Add each doctor's actual clinic address/location in the owner dashboard.
- Confirm the clinic's final public domain if it will not use the `pages.dev` address.
- Approve a patient privacy notice and data-retention policy appropriate to the clinic.
- Choose a WhatsApp/SMS/email notification provider and configure its credentials before promising automatic appointment reminders.
- Test the owner, receptionist, and doctor workflows with synthetic accounts before staff begin using real patient records.

Do not add real patient information until the clinic contacts and doctor locations are confirmed, the clinic approves its privacy and retention terms, and staff workflows have been tested with synthetic accounts.

## Local development and tests

Requirements: Node.js 22 or newer.

```bash
npm install
npm run build
npm test
npm start
```

Use an isolated Neon test branch for local development and integration tests. Never commit `.env`, database credentials, Auth keys, or bootstrap secrets.
