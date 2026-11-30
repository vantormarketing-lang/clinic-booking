# Booking idempotency and audit log

The public booking form generates a UUID idempotency key for a booking attempt and retains it while the visitor retries the same selected slot. Selecting a different slot resets the key. The API hashes the key before storing it, scopes the key by clinic, and stores the response so a duplicate request can replay the result without creating another appointment. The table does not store the raw idempotency key.

Public booking events record a small audit event containing the appointment ID, doctor ID, and visit type only. Appointment status changes record the staff actor ID and old/new statuses. An owner-only `GET /api/staff/audit?limit=50` endpoint exposes the latest audit rows, capped at 100.

Migration `005_idempotency_and_audit.sql` is additive. It has been applied and catalog-verified on the isolated Neon test branch only. Production has not been migrated or deployed with this feature.

## Verification still required

- Run the full CI suite and Docker build.
- Apply the migration on production only after code is ready to deploy together.
- Test booking retry/replay with a real isolated test booking, including two concurrent requests with the same key.
- Confirm the owner-only audit endpoint rejects non-owners.
- Review RLS/least-privilege database design separately. Do not enable RLS on the existing owner-connected backend without request-context transactions and matching policies.
