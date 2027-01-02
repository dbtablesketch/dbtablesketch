// DR-08.7: what the app writes and what the database has are the same. The SQL of each case runs in its
// real database (./database-under-test.ts), the database's own tool writes the schema, and the import
// reads it back into the same diagram, but for what ./way-round-losses.ts lists. SQL Server has no such
// tool, so its catalog is asked. Runs in CI's `sql` job; without a database every test is skipped.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, test } from "vitest";

import {
  asTheDatabaseKeepsIt,
  outlineInOneSpelling,
  withoutGivenNames,
} from "./as-the-database-keeps-it";
import {
  databaseDialect,
  databaseName,
  hasDatabase,
  runOnDatabase,
  runProgram,
  scriptInFreshDatabase,
} from "./database-under-test";
import { dumpedSchema, expectSuccess } from "./laravel/laravel-app-under-test";
import { sqlserverDiagram } from "./laravel/sqlserver-schema";
import { wayRoundCases } from "./way-round-cases";
import { casesWithoutSigns } from "./way-round-losses";
import { detectedDialect, exportedCase, importedSql } from "./way-round-steps";

describe("out of a diagram and in again", () => {
  let temporaryFolder = "";

  beforeAll(() => {
    temporaryFolder = mkdtempSync(join(tmpdir(), "way-round-"));
  });

  afterAll(() => {
    rmSync(temporaryFolder, { recursive: true, force: true });
  });

  const cases = wayRoundCases.filter(({ dialect }) => !hasDatabase || dialect === databaseDialect);
  for (const wayRoundCase of cases) {
    const { slug, dialect } = wayRoundCase;
    test.skipIf(!hasDatabase)(
      `DR-08.7 ${slug} comes back from ${databaseName} as it was`,
      async () => {
        const { diagram, sql } = await exportedCase(wayRoundCase);
        const expected = outlineInOneSpelling(asTheDatabaseKeepsIt(diagram));
        const name = `way_round_${slug}`;
        if (dialect === "sqlserver") {
          expectSuccess(runOnDatabase(scriptInFreshDatabase(dialect, name, sql)));
          const found = withoutGivenNames(sqlserverDiagram(name), diagram);
          expect(outlineInOneSpelling(found)).toEqual(expected);
          return;
        }
        const file = join(temporaryFolder, `${slug}.sqlite`);
        expectSuccess(
          dialect === "sqlite"
            ? runProgram("sqlite3", ["-bail", file], { input: sql })
            : runOnDatabase(scriptInFreshDatabase(dialect, name, sql)),
        );
        const dump = dumpedSchema(dialect === "sqlite" ? file : name, dialect);
        const imported = await importedSql(dump, dialect);
        expect({
          outline: outlineInOneSpelling(withoutGivenNames(imported.diagram, diagram)),
          warnings: imported.warnings,
          // SQLite's own table of counters is in `.schema`, and the log names it.
          skipped: imported.skipped.filter(({ statement }) => !/ sqlite_sequence/.test(statement)),
        }).toEqual({ outline: expected, warnings: [], skipped: [] });
        if (!casesWithoutSigns.includes(slug)) {
          expect(await detectedDialect(dump, dialect)).toBe(dialect);
        }
      },
      60_000,
    );
  }
});
