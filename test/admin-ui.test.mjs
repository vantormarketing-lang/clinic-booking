import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("new doctor specialty is restricted to the exact public booking catalog", async () => {
  const html = await readFile(new URL("../public/admin-doctor-new.html", import.meta.url), "utf8");
  assert.match(html, /<select id="doctorSpecialty" required>/);
  for (const specialty of ["طب عام","طب الأسرة","باطنة","قلب وأوعية دموية","أطفال وحديثي الولادة","نساء وتوليد","عظام","جلدية","أنف وأذن وحنجرة","أسنان","جراحة عامة","أعصاب","طب نفسي"]) {
    assert.ok(html.includes(`<option value="${specialty}">${specialty}</option>`));
  }
  assert.doesNotMatch(html, /<input id="doctorSpecialty"/);
});

test("admin UI is present and uses staff API, not direct database access", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /\/staff\/me/);
  assert.match(html, /\/staff\/appointments/);
  assert.match(html, /\/staff\/doctors/);
  assert.doesNotMatch(html, /SUPABASE_KEY|DATABASE_URL|localStorage|sessionStorage/);
});

test("doctor detail editing and doctor creation live on separate owner-only pages", async () => {
  const detail = await readFile(new URL("../public/admin-doctor.html", import.meta.url), "utf8");
  const create = await readFile(new URL("../public/admin-doctor-new.html", import.meta.url), "utf8");
  assert.match(detail, /role!=="owner"/);
  assert.match(detail, /saveProfile/);
  assert.match(detail, /saveSchedule/);
  assert.match(detail, /saveLink/);
  assert.match(create, /session\.staff\.role!=="owner"/);
  assert.match(create, /\/staff\/doctors/);
});

test("appointment status UI preserves current status without granting doctors forbidden transitions", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /if\(!options\.includes\(a\.status\)\)/);
  assert.match(html, /current\.disabled=true/);
  assert.match(html, /staff\.staff\.role==="doctor"\?\["arrived","in_progress","done"\]/);
  assert.match(html, /\["booked","confirmed","arrived","in_progress","done","cancelled","no_show"\]/);
});

test("owner team UI explains that staff accounts must exist in Neon Auth before role assignment", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /admin-setup\.html/);
  assert.match(html, /auth_user_not_found/);
  assert.match(html, /الحساب غير موجود بعد/);
});

test("login signup link is presented as staff account creation after first owner activation", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /إنشاء حساب موظف جديد/);
  assert.doesNotMatch(html, /تهيئة أول مالك/);
});
