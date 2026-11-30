import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

test("public booking page uses the Railway API and not the legacy Supabase client", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const rootHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.equal(rootHtml, html, "root and public booking entrypoints must remain identical");
  assert.match(html, /clinic-booking-api-production-128b50ae\\.up\\.railway\\.app\\/api/);
  assert.match(html, /api\\("\/public\//);
  assert.match(html, /\/busy\?/);
  assert.match(html, /\/bookings/);
  assert.match(html, /new Set\(doctors\.map/);
  assert.doesNotMatch(html, /supabase-js|SUPABASE_URL|busy_slots|book_appointment/);
});

test("public booking inline script parses successfully", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1, "the booking page should have one self-contained inline script");
  assert.doesNotThrow(
    () => new vm.Script(scripts[0][1], { filename: "public/index.html#0" }),
    "public booking JavaScript should parse"
  );
});

test("booking page validates Egyptian mobile numbers and clinic-time scheduling", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(html, /01\\d\{9\}/);
  assert.match(html, /startsAt:slot\.toISOString\(\)/);
  assert.match(html, /clinicLocalTimeToUtc/);
  assert.match(html, /clinicTimeZone\(\)/);
});
