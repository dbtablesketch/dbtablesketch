import { describe, expect, test } from "bun:test";

import {
  engineCoverageProblems,
  engineNames,
  kindOfCell,
  readEngineCoverageFile,
  testFilesOf,
} from "./engine-coverage";

const head = `| Feature | ${engineNames.join(" | ")} |\n| --- | --- | --- | --- | --- | --- |\n`;
const testedCell = "`core/export/export.test.ts`";

function problemsOf(
  cells: string[],
  { allowsMissing = true, feature = "Enums" }: { allowsMissing?: boolean; feature?: string } = {},
): string[] {
  const documentText = `${head}| ${feature} | ${cells.join(" | ")} |\n`;
  const hasFile = (path: string) =>
    path === "apps/web/src/lib/core/ts-core/export/export.test.ts" || path === "notes.md";
  return engineCoverageProblems(documentText, hasFile, { allowsMissing });
}

/** A row whose other four cells are right. */
const rowWith = (cell: string) => [cell, ...Array<string>(4).fill(testedCell)];

describe("the tables of this checkout", () => {
  // Part 5 of docs/plans/tasks/every-engine/ turns `allowsMissing` off.
  test("DR-08.7 have a test, a reason or a part for every feature on every database", () => {
    const { documentText, hasFile } = readEngineCoverageFile();
    expect(engineCoverageProblems(documentText, hasFile, { allowsMissing: true })).toEqual([]);
  });
});

describe("engineCoverageProblems", () => {
  test("DR-08.7 accepts test files, a reason and a gap that names its part", () => {
    expect(problemsOf(rowWith(testedCell))).toEqual([]);
    expect(problemsOf(rowWith(`${testedCell}, ${testedCell}`))).toEqual([]);
    expect(problemsOf(rowWith("no: has no arrays (3)"))).toEqual([]);
    expect(problemsOf(rowWith("none yet (part 2)"))).toEqual([]);
  });

  test("DR-08.7 refuses an empty cell, a word that says nothing and a file that is not there", () => {
    expect(problemsOf(rowWith(""))).toEqual(["Line 3, Enums, PostgreSQL: is empty"]);
    for (const cell of ["yes", "no:", "none yet", `tested in ${testedCell}`]) {
      expect(problemsOf(rowWith(cell))).toEqual([
        'Line 3, Enums, PostgreSQL: names no test files, no reason after "no:" and no "none yet (part N)"',
      ]);
    }
    expect(problemsOf(rowWith("`e2e/gone.spec.ts`"))).toEqual([
      "Line 3, Enums, PostgreSQL: apps/web/tests/e2e/gone.spec.ts does not exist",
    ]);
    expect(problemsOf(rowWith("`notes.md`"))).toEqual([
      "Line 3, Enums, PostgreSQL: notes.md is no test file",
    ]);
  });

  test("DR-08.7 refuses a gap once none is allowed", () => {
    expect(problemsOf(rowWith("none yet (part 2)"), { allowsMissing: false })).toEqual([
      "Line 3, Enums, PostgreSQL: has no test yet",
    ]);
  });

  test("DR-08.7 refuses a row of another length, a feature twice and other columns", () => {
    expect(problemsOf([testedCell])).toEqual(["Line 3, Enums: has 1 cells, not 5"]);
    const row = `| Enums | ${rowWith(testedCell).join(" | ")} |\n`;
    expect(engineCoverageProblems(head + row + row, () => true, { allowsMissing: true })).toEqual([
      "Line 4, Enums: the feature is in the tables more than once",
    ]);
    expect(
      engineCoverageProblems("| Feature | MySQL |\n| --- | --- |\n", () => true, {
        allowsMissing: true,
      }),
    ).toEqual([`A table has the columns MySQL, not ${engineNames.join(", ")}`]);
    expect(engineCoverageProblems("", () => true, { allowsMissing: true })).toEqual([
      "There is no table",
    ]);
  });
});

test("DR-08.7 a cell's kind and its files", () => {
  expect(kindOfCell("no: has none")).toBe("notThere");
  expect(testFilesOf("`rust/src/a_tests.rs`, `server/b.rs`")).toEqual([
    "crates/dbtablesketch-core/src/a_tests.rs",
    "crates/dbtablesketch-server/tests/b.rs",
  ]);
});
