import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor appointments are scoped through doctor staff mapping", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /requireRole\("owner","receptionist","doctor"\)/);
  assert.match(routes, /doctor_staff_links/);
  assert.match(routes, /a\.doctor_id=\$4/);
  assert.match(routes, /doctor_status_forbidden/);
  assert.match(routes, /doctor_not_linked/);\n  assert.match(routes, /staff\\/doctors\\/:id\\/link/);\n  assert.match(routes, /requireRole\\("owner"\\)/);\n  assert.match(routes, /user_already_linked/);\n  assert.match(routes, /doctor_already_linked/);
});
test("doctor link migration enforces clinic-scoped staff and doctor foreign keys", async () => {
  const migration = await readFile(new URL("../migrations/003_doctor_staff_links.sql", import.meta.url), "utf8");
  assert.match(migration, /FOREIGN KEY \(user_id, clinic_id\)/);
  assert.match(migration, /FOREIGN KEY \(doctor_id, clinic_id\)/);
  assert.match(migration, /UNIQUE \(doctor_id, clinic_id\)/);
});
test("admin dashboard gives doctors only allowed status choices", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /staff\.staff\.role==="doctor"\?\["arrived","in_progress","done"\]/);\n  assert.match(html, /linked_user_id/);\n  assert.match(html, /معرّف مستخدم Neon Auth/);
});
