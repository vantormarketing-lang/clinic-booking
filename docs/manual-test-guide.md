# Manual Test Guide (synthetic records only)

Use only fake patient names and phone numbers while validating this test environment.

## Public booking
1. Open the booking page with the configured clinic slug.
2. Confirm clinic title, doctors, specialty/fees, and dates appear.
3. Pick a doctor/date/time and submit a valid synthetic patient.
4. Confirm success message and returned booking ID.
5. Attempt malformed phone and short name; confirm form validation prevents submission.
6. Refresh busy slots and confirm booked time no longer appears.
7. Try a time outside schedule or in the past; API should reject it.
8. Attempt two simultaneous bookings for the same doctor/time; only one should succeed.

## Staff admin UI
1. Open `/admin.html`.
2. Verify invalid token shows an error and does not reveal private appointment information.
3. Verify a valid staff token connects and displays role.
4. Filter appointments by date.
5. Owner/reception should see status controls; other roles should not.
6. Owner can toggle doctor active status; receptionist/doctor controls are disabled.\n7. Owner links a synthetic staff user with doctor role using the Neon Auth user ID; verify linked ID appears.\n8. Try linking a receptionist/owner user ID and confirm rejection.\n9. Try linking a user to two doctors and confirm conflict response.\n10. Confirm doctor login sees only linked doctor appointments and can only change allowed status.
11. Log out; token field clears and dashboard is hidden.

## Security / deployment
- Verify unauthorized staff endpoints return 401/403.
- Verify clinic-scoped API does not leak other clinics' records.
- Never use real patient data in test branch.
- Test admin page on mobile and desktop.
- Record any failing step and the error message, without sharing patient details.
