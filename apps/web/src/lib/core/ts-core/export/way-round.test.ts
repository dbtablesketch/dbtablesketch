// DR-08.7: the import reads the app's own SQL of every database in both cores the same, and knows whose
// it is; for SQL Server, which has no tool that writes its schema as SQL, it gives back the diagram.
// The way through the databases is in ./way-round-on-databases.test.ts.
import { readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { startStaticCoreWorkers } from "../../cores-under-test";
import {
  asTheDatabaseKeepsIt,
  outlineInOneSpelling,
  withoutGivenNames,
} from "./as-the-database-keeps-it";
import { everyDialect } from "./every-type-cases";
import { schemaOutline } from "./laravel/schema-outline";
import { wayRoundCases } from "./way-round-cases";
import { wayRoundLosses, wordsOnMissingSigns } from "./way-round-losses";
import { detectedDialect, exportedCase, importedSql } from "./way-round-steps";

describe("the app's own SQL, read back", () => {
  for (const dialect of everyDialect) {
    const cases = wayRoundCases.filter((one) => one.dialect === dialect);

    test(`DR-08.7 both cores read the SQL of ${dialect} the same`, async () => {
      expect(cases.length).toBeGreaterThan(6);
      for (const wayRoundCase of cases) {
        const { sql } = await exportedCase(wayRoundCase);
        const [inTypescript, inRust] = [
          await importedSql(sql, dialect),
          await importedSql(sql, dialect, startStaticCoreWorkers()),
        ].map(({ diagram, ...log }) => ({ outline: schemaOutline(diagram), ...log }));
        expect(inRust, wayRoundCase.slug).toEqual(inTypescript);
        expect(await detectedDialect(sql, dialect, startStaticCoreWorkers())).toBe(dialect);
      }
    }, 60_000);

    test(`DR-08.7 the import knows the SQL of ${dialect} and leaves nothing of it out`, async () => {
      for (const wayRoundCase of cases) {
        const { sql } = await exportedCase(wayRoundCase);
        expect(await detectedDialect(sql, dialect), wayRoundCase.slug).toBe(dialect);
        const { warnings, skipped } = await importedSql(sql, dialect);
        expect({ warnings, skipped }, wayRoundCase.slug).toEqual({ warnings: [], skipped: [] });
      }
    });
  }

  for (const wayRoundCase of wayRoundCases.filter(({ dialect }) => dialect === "sqlserver")) {
    test(`DR-08.7 ${wayRoundCase.slug} comes back from its script as it was`, async () => {
      const { diagram, sql } = await exportedCase(wayRoundCase);
      const imported = await importedSql(sql, "sqlserver");
      expect(outlineInOneSpelling(withoutGivenNames(imported.diagram, diagram))).toEqual(
        outlineInOneSpelling(asTheDatabaseKeepsIt(diagram)),
      );
    });
  }
});

test("DR-08.7 the docs say what each database keeps otherwise", () => {
  const importPage = readFileSync(
    new URL("../../../../../../../docs/wiki/editor/import.md", import.meta.url),
    "utf8",
  );
  const rows = importPage.split("\n");
  for (const { row, words } of Object.values(wayRoundLosses).flat()) {
    const found = rows.find((line) => line.startsWith(`| ${row} |`) && line.includes(words));
    expect(found, `${row}: ${words}`).toBeDefined();
  }
  expect(importPage).toContain(wordsOnMissingSigns);
});
