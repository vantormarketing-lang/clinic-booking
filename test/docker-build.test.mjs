import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Docker build includes auth client source, migration files, and runtime assets", async () => {
 const docker = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
 assert.match(docker, /COPY public \.\/public\nCOPY migrations \.\/migrations\nRUN npm run build/);
 assert.match(docker, /COPY --from=build \/app\/public \.\/public/);
 assert.match(docker, /COPY --from=build \/app\/migrations \.\/migrations/);
 assert.match(docker, /npm install --omit=dev/);
});
