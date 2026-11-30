import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { buildUpstreamUrl } from "../functions/api/[[path]].js";

test("public booking page uses the Cloudflare API proxy to Railway, not the legacy Supabase client", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const rootHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.equal(rootHtml, html, "root and public booking entrypoints must remain identical");
  assert.ok(html.includes('const API_BASE="/api";'));
  assert.match(html, /api\("\/public\//);
  assert.match(html, /\/busy\?/);
  assert.match(html, /\/bookings/);
  assert.ok(html.includes('const cats=["طب عام","طب الأسرة","باطنة","قلب وأوعية دموية","أطفال وحديثي الولادة","نساء وتوليد","عظام","جلدية","أنف وأذن وحنجرة","أسنان","جراحة عامة","أعصاب","طب نفسي"];'), "the complete specialty catalog must render regardless of doctor availability");
  assert.match(html, /doctors=\(Array\.isArray\(doctorData\)\?doctorData: \[\]\)\.filter\(d=>sched\.some\(s=>s\.doctor_id===d\.id\)\)/, "booking doctors remain filtered to doctors with schedules");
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

test("booking dates and start times use the clinic timezone rather than the visitor timezone", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
  const start = script.indexOf("const clinicTimeZone");
  const end = script.indexOf("const API_BASE", start);
  assert.ok(start >= 0 && end > start, "timezone helpers should exist in the booking script");
  const helpers = script.slice(start, end);
  const functions = vm.runInNewContext(
    helpers + ";({dateKey,clinicLocalTimeToUtc,clinicWeekday})",
    { clinic: { timezone: "Africa/Cairo" } }
  );
  assert.equal(functions.dateKey(new Date("2026-11-30T23:30:00.000Z")), "2026-12-01");
  assert.equal(functions.clinicLocalTimeToUtc("2026-12-01", "09:00").toISOString(), "2026-12-01T07:00:00.000Z");
  assert.equal(functions.clinicWeekday("2026-12-01"), 2);
});

test("Cloudflare API proxy forwards the public booking API paths to Railway", async () => {
  const proxy = await readFile(new URL("../functions/api/[[path]].js", import.meta.url), "utf8");
  assert.match(proxy, /clinic-booking-api-production-128b50ae\.up\.railway\.app/);
  assert.ok(proxy.includes('url.pathname.replace(/^\\/api/, "")'));
  assert.match(proxy, /request\.arrayBuffer\(\)/);
  assert.match(proxy, /authorization/);
});

test("Cloudflare proxy maps health endpoints to Railway root while preserving API and query paths", () => {
  const origin = "https://orvana-clinic.pages.dev";
  const upstream = "https://clinic-booking-api-production-128b50ae.up.railway.app";
  assert.equal(buildUpstreamUrl(origin + "/api/health"), upstream + "/health");
  assert.equal(buildUpstreamUrl(origin + "/api/health/db"), upstream + "/health/db");
  assert.equal(
    buildUpstreamUrl(origin + "/api/public/demo-clinic/busy?date=2026-12-01&doctorId=abc"),
    upstream + "/api/public/demo-clinic/busy?date=2026-12-01&doctorId=abc"
  );
  assert.equal(buildUpstreamUrl(origin + "/api/config"), upstream + "/api/config");
});
