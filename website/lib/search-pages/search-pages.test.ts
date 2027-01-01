// The search pages against the docs they lead to, the site's other pages, and the app's own core,
// which reads each example as the app does when its link is opened (#1586).
import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { Diagram } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../../apps/web/src/lib/core/core-client";
import { columnTypeText } from "../../../apps/web/src/lib/core/ts-core/column-type-text";
import { primaryKeyColumnIds } from "../../../apps/web/src/lib/core/ts-core/export/primary-key";
import { createTypescriptCore } from "../../../apps/web/src/lib/core/ts-core/index";
import { docsPageOrder } from "../docs/docs-page-order";
import { appPageLink, exampleLink } from "./example-link";
import { exampleBoard, relationshipLine } from "./relationship-line";
import { type SearchPageExample, searchPages } from "./search-pages";

const websiteFolder = join(import.meta.dir, "..", "..");
const repositoryRoot = join(websiteFolder, "..");

/** The example as the app reads it from its link: a new diagram with the text imported. */
async function readByCore({ format, dialect, text }: SearchPageExample) {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  try {
    await client.request("new", { name: "Example", dialect });
    const reading = await client.request("import.parse", {
      bytes: new TextEncoder().encode(text).buffer as ArrayBuffer,
      format: format === "ddl" ? "sql" : "dbml",
      dialect,
    });
    await client.request("import.apply", {
      import_id: reading.import_id,
      on_conflict: "keep_both",
    });
    const saved = await client.request("serialize", { format: "dbtablesketch" });
    const { schema } = JSON.parse(new TextDecoder().decode(saved.bytes)) as Diagram;
    return { reading, schema };
  } finally {
    client.close();
  }
}

for (const searchPage of searchPages) {
  const { example } = searchPage;

  test(`${searchPage.path} fits into a search result`, () => {
    expect(`${searchPage.title} | DBTableSketch`.length).toBeLessThanOrEqual(60);
    expect(searchPage.description.length).toBeLessThanOrEqual(155);
  });

  test(`${searchPage.path} meets no other page of the site`, () => {
    expect(searchPage.path).toMatch(/^\/[a-z]+(-[a-z]+)*\/$/);
    const folderName = searchPage.path.slice(1, -1);
    // Folders in brackets are groups, whose pages are at the root too.
    const appFolder = join(websiteFolder, "app");
    const groups = readdirSync(appFolder).filter((name) => name.startsWith("("));
    for (const folder of ["", ...groups]) {
      expect(existsSync(join(appFolder, folder, folderName)), `${folder}/${folderName}`).toBe(
        false,
      );
    }
    expect(existsSync(join(websiteFolder, "public", folderName))).toBe(false);
  });

  test(`${searchPage.path} leads to docs pages and pages of the app that exist`, () => {
    const docsPaths = docsPageOrder(join(repositoryRoot, "docs", "wiki"));
    for (const { docsPath } of [...searchPage.questions, ...searchPage.docsPages]) {
      expect(docsPaths).toContain(docsPath);
    }
    const appRoutes = join(repositoryRoot, "apps", "web", "src", "routes");
    expect(existsSync(join(appRoutes, searchPage.ownStart.appPage, "+page.svelte"))).toBe(true);
    expect(searchPage.related).not.toContain(searchPage.id);
  });

  test(`${searchPage.path} has three steps and three questions`, () => {
    expect(searchPage.steps.steps).toHaveLength(3);
    expect(searchPage.questions).toHaveLength(3);
  });

  test(`${searchPage.path} draws what the app reads from its example`, async () => {
    const { reading, schema } = await readByCore(example);
    expect(reading.warnings).toEqual([]);
    expect(reading.skipped).toEqual([]);

    const enumNames = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum.name]));
    const nameOf = ({ table_id, column_ids }: { table_id: string; column_ids: string[] }) => {
      const table = schema.tables.find((candidate) => candidate.id === table_id);
      const column = table?.columns.find((candidate) => candidate.id === column_ids[0]);
      return `${table?.name}.${column?.name}`;
    };
    const relationships = schema.relationships.map(({ from, to }) => ({
      from: nameOf(from),
      to: nameOf(to),
    }));
    const foreignKeys = new Set(relationships.map(({ from }) => from));
    const byFrom = (first: { from: string }, second: { from: string }) =>
      first.from.localeCompare(second.from);
    expect(relationships.sort(byFrom)).toEqual([...example.relationships].sort(byFrom));

    const drawnTables = new Map(
      example.tables.map(({ name, columns }) => [
        name,
        columns.map((column) => ({ ...column, key: column.key ?? null })),
      ]),
    );
    const readTables = new Map(
      schema.tables.map((table) => [
        table.name,
        table.columns.map((column) => ({
          name: column.name,
          type: columnTypeText(column.type, enumNames),
          key: primaryKeyColumnIds(table).includes(column.id)
            ? ("primary" as const)
            : foreignKeys.has(`${table.name}.${column.name}`)
              ? ("foreign" as const)
              : null,
        })),
      ]),
    );
    expect(drawnTables).toEqual(readTables);
  });

  test(`${searchPage.path} keeps its diagram on the board`, () => {
    for (const { left, width, top } of example.tables) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(exampleBoard.width);
    }
    for (const relationship of example.relationships) {
      const { path } = relationshipLine(relationship, example.tables);
      expect(path).toStartWith("M");
      expect(path).not.toContain("NaN");
    }
  });
}

test("no two search pages have an address, a title, a description or a heading in common", () => {
  for (const field of ["id", "path", "name", "title", "description", "heading"] as const) {
    expect(new Set(searchPages.map((searchPage) => searchPage[field])).size).toBe(
      searchPages.length,
    );
  }
});

test("the links into the app name the database, encode the text, and go through the app's first page", () => {
  const link = exampleLink("/app/", {
    format: "ddl",
    dialect: "postgresql",
    text: "CREATE TABLE a (id int);\n",
  });
  expect(link).toBe("/app/?driver=pgsql#ddl=CREATE%20TABLE%20a%20%28id%20int%29%3B%0A");
  expect(appPageLink("/app/", "tools/sql-to-diagram")).toBe("/app/?route=tools/sql-to-diagram");
});
