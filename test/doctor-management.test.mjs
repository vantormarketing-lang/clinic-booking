import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor creation and profile editing are owner-only and clinic-scoped", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /post\("\/staff\/doctors",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /INSERT INTO public\.doctors\(clinic_id,name,specialty,slot_minutes,fee\)/);
  assert.match(routes, /patch\("\/staff\/doctors\/:id",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /WHERE clinic_id=\$\d+ AND id=\$\d+/);
  assert.match(routes, /slotMinutes:z\.number\(\)\.int\(\)\.min\(5\)\.max\(240\)/);
});

test("doctor weekly schedule read and replacement routes are owner-only and clinic-scoped", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /get\("\/staff\/doctors\/:id\/schedules",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /put\("\/staff\/doctors\/:id\/schedules",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /SELECT id FROM public\.doctors WHERE id=\$1 AND clinic_id=\$2 FOR UPDATE/);
  assert.match(routes, /DELETE FROM public\.schedules WHERE doctor_id=\$1/);
  assert.match(routes, /INSERT INTO public\.schedules\(doctor_id,weekday,start_time,end_time\)/);
  assert.match(routes, /await client\.query\("BEGIN"\)/);
  assert.match(routes, /await client\.query\("COMMIT"\)/);
  assert.match(routes, /await client\.query\("ROLLBACK"\)/);
});

test("weekly schedule input validates weekdays, times, interval order and overlaps", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /weekday:z\.number\(\)\.int\(\)\.min\(0\)\.max\(6\)/);
  assert.match(routes, /startTime:z\.string\(\)\.regex\(\/\^\(\[01\]\[0-9\]\|2\[0-3\]\):\[0-5\]\[0-9\]\$\//);
  assert.match(routes, /endTime:z\.string\(\)\.regex/);
  assert.match(routes, /item\.startTime>=item\.endTime/);
  assert.match(routes, /overlapping_intervals/);
  assert.match(routes, /z\.array\(scheduleEntry\)\.max\(28\)/);
});

test("admin owner view can add doctors, edit fee and slot length, and maintain weekly schedules", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /id="newDoctorPanel"/);
  assert.match(html, /id="createDoctor"/);
  assert.match(html, /\/staff\/doctors/);
  assert.match(html, /\/schedules/);
  assert.match(html, /إدارة ساعات العمل الأسبوعية/);
  assert.match(html, /حفظ الجدول الأسبوعي/);
  assert.match(html, /حفظ بيانات الطبيب/);
  assert.match(html, /staff\.staff\.role!=="owner"/);
});
