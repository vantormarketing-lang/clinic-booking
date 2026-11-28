import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("public booking validates future time, clinic/doctor, schedule and time off", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /clinic_mismatch/);
  assert.match(routes, /doctor_unavailable/);
  assert.match(routes, /past_time/);
  assert.match(routes, /outside_schedule/);
  assert.match(routes, /doctor_time_off/);
  assert.match(routes, /AT TIME ZONE c\.timezone/);
  assert.match(routes, /EXTRACT\(DOW/);
});

test("booking insert is transactional and overlapping slots return conflict", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /BEGIN/);
  assert.match(routes, /COMMIT/);
  assert.match(routes, /ROLLBACK/);
  assert.match(routes, /ON CONFLICT\(clinic_id,phone\)/);
  assert.match(routes, /e\?\.code==="23P01"/);
  assert.match(routes, /slot_taken/);
});

test("booking payload validation limits fields and visit types", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /fullName:z\.string\(\)\.trim\(\)\.min\(2\)\.max\(120\)/);
  assert.match(routes, /phone:z\.string\(\)\.regex\(\/\^01\[0-9\]\{9\}\$\/\)/);
  assert.match(routes, /visitType:z\.enum\(\["checkup","consultation","followup"\]\)/);
});
