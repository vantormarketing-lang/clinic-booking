import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor appointments are scoped through doctor staff mapping and linking is owner-only", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /requireRole\("owner","receptionist","doctor"\)/);
  assert.match(routes, /doctor_staff_links/);
  assert.match(routes, /a\.doctor_id=\$4/);
  assert.match(routes, /doctor_status_forbidden/);
  assert.match(routes, /doctor_not_linked/);
  assert.match(routes, /invalid_status_transition/);
  assert.match(routes, /invalid_status_transition/);
  assert.match(routes, /status_conflict/);
  assert.match(routes, /current\.rows\[0\]\.status===status\.data/);
  assert.match(routes, /booked:\["confirmed","cancelled","no_show","arrived"\]/);
  assert.match(routes, /staff\/doctors\/:id\/link/);
  assert.match(routes, /requireRole\("owner"\)/);
  assert.match(routes, /user_already_linked/);
  assert.match(routes, /doctor_already_linked/);
  assert.match(routes, /staff_user_not_doctor/);
  assert.match(routes, /staff_user_not_found/);
});
test("doctor link migration enforces clinic-scoped staff and doctor foreign keys", async () => {
  const migration = await readFile(new URL("../migrations/003_doctor_staff_links.sql", import.meta.url), "utf8");
  assert.match(migration, /FOREIGN KEY \(user_id, clinic_id\)/);
  assert.match(migration, /FOREIGN KEY \(doctor_id, clinic_id\)/);
  assert.match(migration, /UNIQUE \(doctor_id, clinic_id\)/);
});
test("admin doctor details page supports owner-only account linking while keeping doctor status choices restricted", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  const detail = await readFile(new URL("../public/admin-doctor.html", import.meta.url), "utf8");
  assert.match(html, /staff\.staff\.role==="doctor"\?\["arrived","in_progress","done"\]/);
  assert.match(detail, /linkedUser/);
  assert.match(detail, /saveLink/);
  assert.match(detail, /\/link/);
  assert.match(detail, /role==="owner"/);
});
test("doctor account link identifiers are only returned to owners", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /linkedUserColumn=req\.staff!\.role==="owner"\?/);
  assert.match(routes, /NULL::text linked_user_id/);
});
