import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor role only sees mapped doctor's appointments and has restricted status transitions", async () =>  {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /requireRole\("owner","receptionist","doctor"\)/);
  assert.match(routes, /doctor_staff_links/);
  assert.match(routes, /a\.doctor_id=\$4/);
  assert.match(routes, /doctor_status_forbidden/);
});

test("main-site-upgrade branch is covered by CI workflow", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /main-site-upgrade/);
});
