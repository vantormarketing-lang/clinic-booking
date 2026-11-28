import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("admin UI is present and uses staff API, not direct database access", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /\/staff\/me/);
  assert.match(html, /\/staff\/appointments/);
  assert.match(html, /\/staff\/doctors/);
  assert.doesNotMatch(html, /SUPABASE_KEY|DATABASE_URL|localStorage|sessionStorage/);
});
test("admin doctor controls are owner-gated and appointment status controls are role-gated", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /staff\.staff\.role!=="owner"/);
  assert.match(html, /staff\.staff\.role==="owner"\|\|staff\.staff\.role==="receptionist"/);
});

test("appointment status UI preserves current status without granting doctors forbidden transitions", async () => {
  const html = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
  assert.match(html, /if\(!options\.includes\(a\.status\)\)/);
  assert.match(html, /current\.disabled=true/);
  assert.match(html, /staff\.staff\.role==="doctor"\?\["arrived","in_progress","done"\]/);
  assert.match(html, /\["booked","confirmed","arrived","in_progress","done","cancelled","no_show"\]/);
});
