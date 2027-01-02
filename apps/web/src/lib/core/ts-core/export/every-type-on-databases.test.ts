// DR-08.7: every type, default and kind of index of a catalog runs on its real database, as the
// exporter writes them (./every-type-cases.ts). When a table is refused, each of its columns and
// indexes runs alone, so the failure names all that the database does not take. Runs in CI's `sql`
// job; without a database every test is skipped.
import type { Table } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";
import {
  databaseDialect,
  databaseName,
  hasDatabase,
  runOnDatabase,
  scriptInFreshDatabase,
  type TestedDialect,
} from "./database-under-test";
import {
  diagramOfTables,
  everyDialect,
  everyTypeTables,
  insertOfDefaults,
  madeFirst,
  tablesTakingEmptyRows,
} from "./every-type-cases";

async function exportedSql(dialect: TestedDialect, tables: Table[]): Promise<string> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagramOfTables(dialect, tables)) });
  const exported = await client.request("export", { format: "sql", scope: "all", options: {} });
  client.close();
  return new TextDecoder().decode(exported.bytes);
}

/** What the database says against a table of its own database, or null when it takes it. */
async function refusalOf(
  dialect: TestedDialect,
  freshDatabaseName: string,
  table: Table,
): Promise<string | null> {
  const sql = [
    madeFirst[dialect] ?? "",
    await exportedSql(dialect, [table]),
    tablesTakingEmptyRows.includes(table.name) ? insertOfDefaults(dialect, table.name) : "",
  ].join("\n");
  const result = runOnDatabase(scriptInFreshDatabase(dialect, freshDatabaseName, sql));
  return result.exitCode === 0 ? null : result.output.trim();
}

/** The table with one of its columns only, or with one of its indexes only. */
function partsOf(table: Table): { part: string; table: Table }[] {
  const indexParts = table.indexes.map((index) => ({
    part: `index ${index.name}`,
    table: { ...table, indexes: [index] },
  }));
  const columnParts = table.columns.map((column) => ({
    part: `column ${column.name}`,
    table: { ...table, columns: [column], indexes: [] },
  }));
  return [...columnParts, ...indexParts];
}

describe("every type of a catalog on its real database", () => {
  const dialects = everyDialect.filter((dialect) => !hasDatabase || dialect === databaseDialect);
  for (const dialect of dialects) {
    for (const table of everyTypeTables(dialect)) {
      test.skipIf(!hasDatabase)(
        `DR-08.7 ${table.name} of ${dialect} runs on ${databaseName}`,
        async () => {
          const refusal = await refusalOf(dialect, table.name, table);
          if (refusal === null) {
            return;
          }
          const refusedParts: Record<string, string> = { "the whole table": refusal };
          for (const [position, { part, table: smallTable }] of partsOf(table).entries()) {
            const partRefusal = await refusalOf(
              dialect,
              `${table.name}_${position + 1}`,
              smallTable,
            );
            if (partRefusal !== null) {
              refusedParts[part] = partRefusal;
            }
          }
          expect(refusedParts).toEqual({});
        },
        180_000,
      );
    }
  }
});
