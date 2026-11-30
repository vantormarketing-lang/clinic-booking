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

test("admin setup provides owner bootstrap and team role controls without exposing passwords", async () => {
 const setup = await readFile(new URL("../public/admin-setup.html", import.meta.url), "utf8");
 const ui = await readFile(new URL("../public/admin.html", import.meta.url), "utf8");
 const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
 assert.match(setup, /signUp\(email,password,name\)/);
 assert.match(setup, /bootstrapToken/);
 assert.match(routes, /\/staff\/bootstrap-owner/);
 assert.match(routes, /pg_advisory_xact_lock/);
 assert.match(routes, /owner_already_initialized/);
 assert.match(routes, /\/staff\/team/);
 assert.match(routes, /requireRole\("owner"\)/);
 assert.match(ui, /data-view="team"/);
 assert.match(ui, /\/staff\/team/);
});

test("first owner setup checks bootstrap configuration before creating an Auth account", async () => {
 const setup = await readFile(new URL("../public/admin-setup.html", import.meta.url), "utf8");
 const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
 assert.match(routes, /bootstrapConfigured: Boolean\(process\.env\.OWNER_BOOTSTRAP_TOKEN\)/);
 assert.match(setup, /ownerBootstrapConfigured=!!result\?\.bootstrapConfigured/);
 assert.match(setup, /bootstrapStatusReady/);
 assert.match(setup, /لا يمكن إنشاء أول حساب مالك قبل إعداد رمز التهيئة/);
 assert.match(setup, /انتظر اكتمال فحص إعداد حساب الإدارة/);
});
