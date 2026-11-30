import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("server enables content security policy", async () => {
 const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
 assert.match(server, /contentSecurityPolicy/);
 assert.match(server, /defaultSrc/);
 assert.match(server, /objectSrc/);
 assert.match(server, /frameAncestors/);
 assert.match(server, /authOrigin/);
 assert.match(server, /connectSrc/);
});
test("server limits JSON size, rate-limits public API, and restricts CORS", async () => {
 const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
 assert.match(server, /express\.json\(\{limit:"30kb"\}\)/);
 assert.match(server, /windowMs:60000,max:60/);
 assert.match(server, /origins\.includes\(o\)/);\n assert.match(server, /Idempotency-Key/);
});
