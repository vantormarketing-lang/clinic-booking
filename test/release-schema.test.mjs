import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("API applies database migrations under an advisory lock before listening", async () => {
  const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
  assert.match(server, /pg_advisory_xact_lock/);
  assert.match(server, /001_booking_indexes\.sql/);
  assert.match(server, /002_operational_indexes\.sql/);
  assert.match(server, /003_doctor_staff_links\.sql/);
  assert.match(server, /004_doctor_locations\.sql/);
  assert.ok(server.indexOf("await runMigrations()") < server.indexOf("app.listen"));
});

test("doctor staff-link migration is repeatable and preserves clinic-scoped foreign keys", async () => {
  const migration = await readFile(new URL("../migrations/003_doctor_staff_links.sql", import.meta.url), "utf8");
  assert.match(migration, /IF NOT EXISTS/);
  assert.match(migration, /FOREIGN KEY \(user_id, clinic_id\)/);
  assert.match(migration, /FOREIGN KEY \(doctor_id, clinic_id\)/);
  assert.match(migration, /UNIQUE \(doctor_id, clinic_id\)/);
});

test("Docker image includes the migration files required by API startup", async () => {
  const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
  assert.match(dockerfile, /COPY migrations \.\/migrations/);
  assert.match(dockerfile, /COPY --from=build \/app\/migrations \.\/migrations/);
});

test("database health endpoint verifies required admin schema, not only SELECT 1", async () => {
  const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
  assert.match(server, /doctor_staff_links/);
  assert.match(server, /doctor_address/);
  assert.match(server, /r\.status\(schemaReady\?200:503\)/);
});
