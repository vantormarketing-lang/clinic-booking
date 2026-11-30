import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

test("admin inline scripts parse successfully on all admin pages", async () => {
  for (const path of ["public/admin.html", "public/admin-doctor.html", "public/admin-doctor-new.html"]) {
    const html = await readFile(new URL("../" + path, import.meta.url), "utf8");
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.ok(scripts.length > 0, path + " should include an inline script");
    for (const [index, match] of scripts.entries()) {
      assert.doesNotThrow(
        () => new vm.Script(match[1], { filename: path + "#" + index }),
        path + " inline script " + index + " should parse"
      );
    }
  }
});
