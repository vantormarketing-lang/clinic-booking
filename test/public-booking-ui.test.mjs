import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

test("public booking page uses the Railway API and not the legacy Supabase client", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /clinic-booking-api-production-128b50ae\.up\.railway\.app\/api/);
  assert.match(html, /\/public\//);
  assert.match(html, /\/busy\?/);
  assert.match(html, /\/bookings/);
  assert.doesNotMatch(html, /supabase-js|SUPABASE_URL|busy_slots|book_appointment/);
});

test("public booking inline script parses successfully", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, "the booking page should have one self-contained inline script");
  assert.doesNotThrow(
    () => new vm.Script(scripts[0][1], { filename: "index.html#0" }),
    "public booking JavaScript should parse"
  );
});

test("booking page validates the expected Egyptian mobile format and sends a clinic-time ISO instant", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /\^01\[0-9\]\{9\}\$/);
  assert.match(html, /state\.slot\.toISOString\(\)/);
  assert.match(html, /localClinicDateTimeToUtc/);
});
