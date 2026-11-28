import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Docker build includes auth client source and copies generated bundle into runtime", async () => {
 const docker = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
 assert.match(docker, /COPY public \.\/public\nRUN npm run build/);
 assert.match(docker, /COPY --from=build \/app\/public \.\/public/);
 assert.match(docker, /npm install --omit=dev/);
});
