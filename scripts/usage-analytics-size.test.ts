import { expect, test } from "bun:test";

import type { BundleSizes } from "./bundle-size";
import { usageAnalyticsSizeProblems } from "./usage-analytics-size";

function sizesOf(firstLoadGzipBytes: number): BundleSizes {
  return { firstLoadGzipBytes, codeEditorGzipBytes: 0, totalGzipBytes: 0, firstLoadFiles: [] };
}

test("the usage analytics may add a few hundred bytes to the first load, and no more", () => {
  expect(usageAnalyticsSizeProblems(sizesOf(1000), sizesOf(1600))).toEqual([]);
  expect(usageAnalyticsSizeProblems(sizesOf(1000), sizesOf(1601))).toEqual([
    "The usage analytics add 601 bytes gzip to the first load, over their budget of 600 bytes",
  ]);
});
