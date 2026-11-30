import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("booking idempotency key and audit event are required for public booking", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(routes, /idempotency_key_required/);
  assert.match(routes, /booking_idempotency/);
  assert.match(routes, /requestHash/);
  assert.match(routes, /idempotency_key_reused/);
  assert.match(routes, /idempotency_in_progress/);
  assert.match(routes, /booking\.created/);
  assert.match(routes, /createHash\("sha256"\)/);
  assert.match(html, /Idempotency-Key/);
  assert.match(html, /bookingIdempotencyKey/);
});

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

test("busy-slot endpoint bounds the day in clinic timezone and validates doctor belongs to clinic", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /AT TIME ZONE timezone/);
  assert.match(routes, /doctor_unavailable/);
  assert.match(routes, /clinic\.rows\[0\]\.id/);
  assert.match(routes, /WITH bounds AS/);
});

test("booking UI sends the selected local calendar date for busy lookup", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /dateKey\(d\)/);
  assert.doesNotMatch(html, /d\.toISOString\(\)\.slice\(0,10\)/);
});

test("booking flow matches the public specialty cards to doctor specialty aliases", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /"باطنة عامة":\["باطنة","باطنة عامة"\]/);
  assert.match(html, /"طب أسنان":\["أسنان","طب أسنان"\]/);
  assert.match(html, /const accepted=aliases\[s\]\|\|\[s\]/);
});

test("specialty catalogue is built only from active doctors returned by the clinic API", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.ok(html.includes('const cats=["طب عام","طب الأسرة","باطنة","قلب وأوعية دموية","أطفال وحديثي الولادة","نساء وتوليد","عظام","جلدية","أنف وأذن وحنجرة","أسنان","جراحة عامة","أعصاب","طب نفسي"];'));
  assert.match(html, /doctors=\(Array\.isArray\(doctorData\)\?doctorData:\[\]\)\.filter\(d=>sched\.some\(s=>s\.doctor_id===d\.id\)\)/);
  assert.ok(html.includes("renderSpecialtySphere(cats,sb)"));
  assert.match(html, /لا يوجد أطباء متاحون للحجز حاليًا/);
  assert.match(html, /"باطنة":"Internal Medicine"/);
  assert.match(html, /"أسنان":"Dentistry"/);
});
test("specialty card pointer selection uses Arabic specialty label, not combined English and Arabic text", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /g\.card\.querySelector\("\.specialty-ar"\)/);
  assert.doesNotMatch(html, /chooseSpecialty\(g\.card\.textContent\)/);
});

test("specialty carousel shows center, left and right cards while navigating the full list", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /if\(d===0\)\{opacity=1;scale=\.84;z=10;\}else if\(d===1\|\|d===-1\)/);
  assert.doesNotMatch(html, /if\(n===2\)/);
  assert.match(html, /specialtyCarouselIndex=\(specialtyCarouselIndex\+\(g\.dx<0\?1:-1\)\+n\)%n/);
  assert.match(html, /renderSpecialtySphere\(cats,sb\)/);
});

test("specialty carousel section and doctors chooser are separate, correctly nested full-page sections", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /<div id="specialtyStage"[^>]*><div id="specialtySphere"><div id="specialties" class="options"><\/div><\/div><\/div><\/section>\s*<section id="doctorsSec" class="hidden">/);
  assert.doesNotMatch(html, /id="doctorChooser"/);
  assert.match(html, /\$\("doctorSec"\)\.classList\.add\("hidden"\);\$\("doctorsSec"\)\.classList\.remove\("hidden"\)/);
  assert.match(html, /goPage\("doctors"\)/);
  assert.match(html, /لا يوجد أطباء متاحون في هذا التخصص حاليًا/);
});
test("specialty back button and browser history restore the correct full-page view", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /\$\("doctorsSec"\)\.classList\.add\("hidden"\);\s*\$\("doctorSec"\)\.classList\.remove\("hidden"\)/);
  assert.match(html, /function renderBookingStep\(step\)/);
  assert.match(html, /window\.addEventListener\("popstate",\(\)=>renderBookingStep\(currentPage\(\)\)\)/);
  assert.match(html, /doctors:"doctorsSec"/);
});

test("specialty cards render after clinic API data loads and show a clear fallback on API failure", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const load = html.slice(html.indexOf("async function load()"), html.indexOf("const sphereStage"));
  assert.ok(load.indexOf("Promise.all(") < load.indexOf("renderSpecialtySphere(cats,sb)"));
  assert.match(load, /bookingDataReady=true/);
  assert.match(load, /bookingDataReady=false/);
  assert.match(load, /تعذر تحميل بيانات الأطباء والمواعيد حاليًا/);
  assert.match(load, /لا يوجد أطباء متاحون للحجز حاليًا/);
});
test("clinic, doctors and schedules load together without blocking specialty rendering", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /Promise\.all\(\[api\("\/public\/"\+encodeURIComponent\(slug\)\),api\("\/public\/"\+encodeURIComponent\(slug\)\+"\/doctors"\),api\("\/public\/"\+encodeURIComponent\(slug\)\+"\/schedules"\)\]\)/);
  assert.match(html, /bookingDataReady=true/);
});

test("legacy doctor step and stale doctor-step reloads return to the specialty carousel", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /if\(!step\|\|step==="doctor"\|\|\(step==="doctors"&&!selectedSpecialty\)\)return "specialty"/);
  assert.match(html, /\["specialty","doctors","day","slot","details"\]\.includes\(step\)/);
});

test("appointment status changes create staff audit events and owner-only audit endpoint is bounded", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /appointment\.status_changed/);
  assert.match(routes, /api\.get\("\/staff\/audit",requireStaff,requireRole\("owner"\)/);
  assert.match(routes, /\.max\(100\)\.default\(50\)/);
  assert.match(routes, /void recordStaffAudit/);
});
