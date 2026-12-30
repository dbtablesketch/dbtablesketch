import { describe, expect, test } from "bun:test";

import { releaseGraphRows } from "./release-graph-rows";

const beta = { channel: "beta" } as const;
const stable = { channel: "stable" } as const;

describe("release graph", () => {
  test("before the first stable release every beta is on one branch, and main is to come", () => {
    const rows = releaseGraphRows([beta, beta, beta], false);
    expect(rows.map((row) => row.lane)).toEqual(["beta", "beta", "beta"]);
    expect(rows.every((row) => row.isMainToCome)).toBe(true);
    expect(rows.map((row) => row.hasFork)).toEqual([false, false, true]);
  });

  test("betas leave main after a stable release and come back into the next one", () => {
    const rows = releaseGraphRows([beta, stable, beta, beta, stable], false);
    expect(rows.map((row) => row.lane)).toEqual(["beta", "main", "beta", "beta", "main"]);
    expect(rows.map((row) => row.hasFork)).toEqual([true, false, false, true, false]);
    expect(rows.map((row) => row.hasMerge)).toEqual([false, true, false, false, false]);
    expect(rows.map((row) => row.isMainToCome)).toEqual([true, false, false, false, false]);
  });

  test("a branch does not start at the last release shown while older ones follow", () => {
    expect(releaseGraphRows([beta, beta], true).map((row) => row.hasFork)).toEqual([false, false]);
  });

  test("two stable releases in a row have no branch between them", () => {
    const rows = releaseGraphRows([stable, stable], false);
    expect(rows.some((row) => row.hasFork || row.hasMerge)).toBe(false);
  });
});
