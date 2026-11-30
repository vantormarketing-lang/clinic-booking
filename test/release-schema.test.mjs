import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("API verifies the production database schema before listening without DDL permissions", async () => {
  const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
  assert.match(server, /async function verifySchema\(\)/);
  assert.match(server, /to_regclass\('public\.doctor_staff_links'\)/);
  assert.match(server, /doctor_address/);
  assert.match(server, /doctor_clinic_unique/);
  assert.match(server, /booking_idempotency/);
  assert.match(server, /audit_events/);
  assert.match(server, /idempotency_request_hash/);
  assert.ok(server.indexOf("await verifySchema()") < server.indexOf("app.listen"));
  assert.doesNotMatch(server, /ALTER TABLE|CREATE TABLE|CREATE INDEX|runMigrations/);
});

test("doctor account-link migration is repeatable and preserves clinic-scoped foreign keys", async () => {
  const migration = await readFile(new URL("../migrations/003_doctor_staff_links.sql", import.meta.url), "utf8");
  assert.match(migration, /IF NOT EXISTS/);
  assert.match(migration, /FOREIGN KEY \(user_id, clinic_id\)/);
  assert.match(migration, /FOREIGN KEY \(doctor_id, clinic_id\)/);
  assert.match(migration, /UNIQUE \(doctor_id, clinic_id\)/);
});

test("Docker build includes migration assets for controlled release tooling", async () => {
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
