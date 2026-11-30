import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor creation and profile editing are owner-only and clinic-scoped", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /post\("\/staff\/doctors",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /INSERT INTO public\.doctors\(clinic_id,name,specialty,slot_minutes,fee,address,is_active\)/);
  assert.match(routes, /schedules:z\.array\(scheduleEntry\)\.max\(28\)\.default\(\[\]\)/);
  assert.match(routes, /schedule_required_for_active_doctor/);
  assert.match(routes, /await client\.query\("BEGIN"\)/);
  assert.match(routes, /await client\.query\("COMMIT"\)/);
  assert.match(routes, /await client\.query\("ROLLBACK"\)/);
  assert.match(routes, /patch\("\/staff\/doctors\/:id",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /WHERE clinic_id=\$\d+ AND id=\$\d+/);
});

test("doctor details endpoint returns clinic-scoped profile and hours, and scopes doctor users", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /get\("\/staff\/doctors\/:id\/details",requireStaff/);
  assert.match(routes, /doctor_scope_forbidden/);
  assert.match(routes, /linked_user_id/);
  assert.match(routes, /FROM public\.schedules WHERE doctor_id=\$1 ORDER BY weekday,start_time/);
});

test("doctor weekly schedule read and replacement routes are owner-only and clinic-scoped", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /get\("\/staff\/doctors\/:id\/schedules",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /put\("\/staff\/doctors\/:id\/schedules",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /SELECT id FROM public\.doctors WHERE id=\$1 AND clinic_id=\$2 FOR UPDATE/);
  assert.match(routes, /DELETE FROM public\.schedules WHERE doctor_id=\$1/);
  assert.match(routes, /INSERT INTO public\.schedules\(doctor_id,weekday,start_time,end_time\)/);
  assert.match(routes, /overlapping_intervals/);
});

test("doctor list shows compact name specialty and price cards plus separate add-doctor card", async () => {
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

test("doctor details and creation use dedicated pages and preserve the Neon Auth session", async () => {
  const detail = await readFile(new URL("../public/admin-doctor.html", import.meta.url), "utf8");
  const create = await readFile(new URL("../public/admin-doctor-new.html", import.meta.url), "utf8");
  const auth = await readFile(new URL("../public/admin-auth.js", import.meta.url), "utf8");
  assert.match(detail, /admin-doctor\.html/);
  assert.match(detail, /\/details/);
  assert.match(detail, /doctorAddress/);
  assert.match(detail, /scheduleRows/);
  assert.match(detail, /saveLink/);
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
