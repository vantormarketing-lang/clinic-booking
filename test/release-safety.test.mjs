import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("doctor role is not permitted to mutate clinic-wide appointments without doctor-account mapping", async () => {
  const routes = await readFile(new URL("../src/routes.ts", import.meta.url), "utf8");
  assert.match(routes, /requireRole\("owner","receptionist"\)/);
  assert.doesNotMatch(routes, /requireRole\("owner","receptionist","doctor"\)/);
});

test("main-site-upgrade branch is covered by CI workflow", async () => {
  const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  assert.match(workflow, /main-site-upgrade/);
});
