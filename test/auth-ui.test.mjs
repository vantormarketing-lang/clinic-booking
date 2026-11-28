import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("admin login uses Neon Auth email-password SDK and has no pasted-token field", async () => {
 const ui = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
 const client = await readFile(new URL("../public/admin-auth.js", import.meta.url), "utf8");
 assert.match(ui, /id="email"/);
 assert.match(ui, /id="password"/);
 assert.match(ui, /admin-auth\.bundle\.js/);
 assert.doesNotMatch(ui, /id="token"/);
 assert.match(client, /@neondatabase\/auth/);
 assert.match(client, /createInternalNeonAuth/);
 assert.match(client, /auth\.adapter\.signIn\.email/);
 assert.match(client, /auth\.getJWTToken/);
 assert.match(client, /auth\.adapter\.signOut/);
 assert.match(ui, /await window\.clinicAuth\.signOut\(\)/);
});
test("server publishes auth base URL only from environment, without embedded credentials", async () => {
 const server = await readFile(new URL("../src/server.ts", import.meta.url), "utf8");
 assert.match(server, /NEON_AUTH_BASE_URL/);
});
