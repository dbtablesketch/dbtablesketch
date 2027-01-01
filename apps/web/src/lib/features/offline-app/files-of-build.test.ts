import { runInNewContext } from "node:vm";

import { expect, test } from "vitest";

import { withFilesOfBuild } from "./files-of-build.ts";

test("PG-18.3 the built worker knows every file of its build but itself", () => {
  const workerCode = withFilesOfBuild(
    "globalThis.keptFileCount = globalThis.filesOfBuild.length;",
    ["service-worker.js", "index.html", "_app/immutable/workers/core.js", "favicon.svg"],
  );
  const workerScope: { filesOfBuild?: string[]; keptFileCount?: number } = {};
  runInNewContext(workerCode, workerScope);
  expect([...(workerScope.filesOfBuild ?? [])]).toEqual([
    "_app/immutable/workers/core.js",
    "favicon.svg",
    "index.html",
  ]);
  expect(workerScope.keptFileCount).toBe(3);
});

test("PG-18.3 a build without its page stops", () => {
  expect(() => withFilesOfBuild("", ["favicon.svg"])).toThrow("index.html");
});
