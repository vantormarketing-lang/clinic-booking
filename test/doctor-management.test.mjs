import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor creation is owner-only, atomic, and accepts the full profile plus weekly schedule", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /post\("\/staff\/doctors",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /INSERT INTO public\.doctors\(clinic_id,name,specialty,slot_minutes,fee,address,is_active\)/);
  assert.match(routes, /schedules:z\.array\(scheduleEntry\)\.max\(28\)\.default\(\[\]\)/);
  assert.match(routes, /schedule_required_for_active_doctor/);
  assert.match(routes, /await client\.query\("BEGIN"\)/);
  assert.match(routes, /await client\.query\("COMMIT"\)/);
  assert.match(routes, /await client\.query\("ROLLBACK"\)/);
});

test("doctor details endpoint returns clinic-scoped profile and hours, and scopes doctor users", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /get\("\/staff\/doctors\/:id\/details",requireStaff/);
  assert.match(routes, /doctor_scope_forbidden/);
  assert.match(routes, /linked_user_id/);
  assert.match(routes, /FROM public\.schedules WHERE doctor_id=\$1 ORDER BY weekday,start_time/);
  assert.match(routes, /d\.created_at/);
});

test("active doctors cannot have their last working hours removed", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  const start = routes.indexOf('api.put("/staff/doctors/:id/schedules"');
  const end = routes.indexOf('api.patch("/staff/doctors/:id"', start);
  const handler = routes.slice(start, end);
  assert.match(handler, /SELECT id,is_active FROM public\.doctors/);
  assert.match(handler, /doctor\.rows\[0\]\.is_active&&!body\.data\.schedules\.length/);
  assert.match(handler, /schedule_required_for_active_doctor/);
});

test("doctor list shows compact name specialty and fee cards plus a separate add-doctor card", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /className="doctor-card doctor-add-card"/);
  assert.match(html, /className="doctor-card doctor-card-compact"/);
  assert.match(html, /doctor\.specialty/);
  assert.match(html, /doctor\.fee/);
  assert.match(html, /admin-doctor\.html\?id=/);
  assert.match(html, /admin-doctor-new\.html/);
  assert.doesNotMatch(html, /id="newDoctorPanel"/);
  assert.doesNotMatch(html, /id="createDoctor"/);
});

test("doctor details and creation are separate full pages using the shared Neon Auth session", async () => {
  const detail = await readFile(new URL("../public/admin-doctor.html", import.meta.url), "utf8");
  const create = await readFile(new URL("../public/admin-doctor-new.html", import.meta.url), "utf8");
  const auth = await readFile(new URL("../public/admin-auth.js", import.meta.url), "utf8");
  assert.match(detail, /get\("id"\)/);
  assert.match(detail, /\/details/);
  assert.match(detail, /doctorAddress/);
  assert.match(detail, /scheduleRows/);
  assert.match(detail, /saveLink/);
  assert.match(detail, /HTTP 404/);
  assert.match(detail, /\/staff\/doctors/);
  assert.match(create, /error\.message!=="invalid_request"/);
  assert.match(create, /isActive:false/);
  assert.match(create, /\/address/);
  assert.match(create, /\/schedules/);
  assert.match(create, /doctorSpecialty/);
  assert.match(create, /doctorFee/);
  assert.match(create, /doctorAddress/);
  assert.match(create, /schedules/);
  assert.match(create, /إضافة طبيب/);
  assert.match(auth, /async getToken\(\)/);
});

test("appointment refresh errors are isolated from doctor-list errors", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  const start = html.indexOf("async function refresh()");
  const end = html.indexOf("function dashboardMessage", start);
  const refresh = html.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(refresh, /loadDoctors/);
  assert.match(html, /تعذر تحميل قائمة الأطباء/);
});

test("weekly schedule input validates weekdays, times, interval order and overlaps", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /weekday:z\.number\(\)\.int\(\)\.min\(0\)\.max\(6\)/);
  assert.match(routes, /startTime:z\.string\(\)\.regex/);
  assert.match(routes, /endTime:z\.string\(\)\.regex/);
  assert.match(routes, /item\.startTime>=item\.endTime/);
  assert.match(routes, /overlapping_intervals/);
  assert.match(routes, /z\.array\(scheduleEntry\)\.max\(28\)/);
});

test("doctor creation, schedule changes, profile changes and team additions are audit logged", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /doctor\.created/);
  assert.match(routes, /doctor\.schedule_updated/);
  assert.match(routes, /doctor\.profile_updated/);
  assert.match(routes, /team\.member_added/);
  assert.match(routes, /doctor\.link_updated/);
  assert.match(routes, /doctor\.address_updated/);
});
