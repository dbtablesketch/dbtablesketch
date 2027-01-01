// DR-08.7: each of the 20 switches, there and back again (./every-switch-cases.ts): a column that had
// an exact match both ways holds what it held, and what had none is in the report that the Issues panel
// lists; both cores give the same answers. The SQL of each switch runs in CI's `sql` job (./sql-on-databases.test.ts).
import type { Column, Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { afterEach, describe, expect, test } from "vitest";

import { CoreClient } from "../../core-client";
import { startStaticCoreWorkers } from "../../cores-under-test";
import { documentOf } from "../dialect-conversion/dialect-change-session";
import { createTypescriptCore } from "../index";
import { findCatalogType } from "../type-catalog";
import { sqliteAffinity } from "../type-catalog/sqlite-affinity";
import { enumValuesOf } from "./foreign-expressions";
import { openSwitchCase, switchCases, switchDialect, switchPairs } from "./every-switch-cases";

/** The whole number types by their size: each holds what the ones before it hold. */
const wholeNumberTypes = ["tinyint", "smallint", "mediumint", "int", "bigint"];

/** What a column holds: an enum by its values, a whole number by its size, and the rest by family. */
function readColumn(column: Column, { dialect, schema }: Diagram) {
  const { type } = column;
  const values = enumValuesOf(column, schema.enums);
  const catalogType = "name" in type ? findCatalogType(dialect, type.name) : undefined;
  // SQLite takes a name its catalog does not list by the affinity.
  const isWholeNumber =
    catalogType?.family === "integer" ||
    (dialect === "sqlite" && "name" in type && sqliteAffinity(type.name) === "integer");
  const typeName = catalogType?.name ?? ("name" in type ? type.name.toLowerCase() : "");
  const sizeName = typeName === "integer" ? "int" : typeName;
  return {
    size: isWholeNumber ? wholeNumberTypes.indexOf(sizeName) : 0,
    holds: {
      family:
        values.length > 0
          ? values.join(", ")
          : isWholeNumber
            ? "integer"
            : (catalogType?.family ?? type),
      params: "name" in type && !isWholeNumber && values.length === 0 ? type.params : [],
      arrayDepth: type.array_dims,
      isUnsigned: column.unsigned,
      isCounting: column.auto_increment || column.identity !== null,
      isNullable: column.nullable,
      // Functions are written otherwise, and a cast of a text becomes the text.
      hasDefault: column.default !== null,
    },
  };
}

const columnsById = (diagram: Diagram) =>
  new Map(
    diagram.schema.tables.flatMap(({ columns }) =>
      columns.map((column) => [column.id, readColumn(column, diagram)] as const),
    ),
  );

const openClients: CoreClient[] = [];

afterEach(() => {
  for (const client of openClients.splice(0)) {
    client.close();
  }
});

describe("every switch from one database to another", () => {
  test("DR-08.7 has 20 pairs, each with its hard cases and the five templates", () => {
    expect(switchPairs).toHaveLength(20);
    for (const { from, to } of switchPairs) {
      const cases = switchCases.filter(
        (candidate) => candidate.from === from && candidate.to === to,
      );
      const templates = cases.filter(({ slug }) => slug.startsWith("template_"));
      expect(templates).toHaveLength(5);
      expect(cases.length).toBeGreaterThan(templates.length);
    }
  });

  for (const { from, to } of switchPairs) {
    test(`DR-08.7 ${from} to ${to} gives the same report and SQL in both cores`, async () => {
      for (const switchCase of switchCases.filter((one) => one.from === from && one.to === to)) {
        const answers: unknown[] = [];
        for (const transport of [
          inProcessTransport(createTypescriptCore()),
          startStaticCoreWorkers(),
        ]) {
          const client = await openSwitchCase(switchCase, transport);
          openClients.push(client);
          const report = await switchDialect(client, to);
          const exported = await client.request("export", {
            format: "sql",
            scope: "all",
            options: { include_records: true, include_comments: true },
          });
          answers.push({ report, sql: new TextDecoder().decode(exported.bytes).split("\n") });
        }
        expect(answers[1], switchCase.slug).toEqual(answers[0]);
      }
    }, 60_000);
  }

  for (const switchCase of switchCases) {
    test(`DR-08.7 ${switchCase.slug} comes back as it was, but for what is listed`, async () => {
      const client = await openSwitchCase(switchCase);
      const before = columnsById(await documentOf(client));
      const thereReport = await switchDialect(client, switchCase.to);
      const backReport = await switchDialect(client, switchCase.from);
      const after = columnsById(await documentOf(client));
      client.close();
      const listedIds = new Set(
        [thereReport, backReport].flatMap(
          (report) => report?.columns_without_exact_match.map(({ column_id }) => column_id) ?? [],
        ),
      );
      const changedColumns = [...before].filter(([id, column]) => {
        const now = after.get(id)!;
        const isKept =
          JSON.stringify(column.holds) === JSON.stringify(now.holds) && now.size >= column.size;
        return !listedIds.has(id) && !isKept;
      });
      expect(changedColumns.map(([id, column]) => ({ id, column, now: after.get(id) }))).toEqual(
        [],
      );
    });
  }
});
