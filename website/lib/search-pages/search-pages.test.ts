// The search pages against the docs they lead to, the site's other pages, and the app's own core,
// which reads each example as the app does when its link is opened (#1586).
import { expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { Column, Diagram } from "@dbtablesketch/core-protocol";
import {
  longestChatLinkLength,
  writeLink,
  writePrompt,
} from "@dbtablesketch/core-protocol/link-prompts";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../../apps/web/src/lib/core/core-client";
import { columnTypeText } from "../../../apps/web/src/lib/core/ts-core/column-type-text";
import { laravelExporter } from "../../../apps/web/src/lib/core/ts-core/export/laravel/laravel-exporter";
import { primaryKeyColumnIds } from "../../../apps/web/src/lib/core/ts-core/export/primary-key";
import { createTypescriptCore } from "../../../apps/web/src/lib/core/ts-core/index";
import { messages } from "../../../apps/web/src/lib/i18n/en";
import { docsPageOrder } from "../docs/docs-page-order";
import { siteAddress } from "../site-address";
import { appPageLink, exampleLink } from "./example-link";
import { exampleBoard, relationshipLine } from "./relationship-line";
import {
  type SearchPage,
  searchPageById,
  type SearchPageExample,
  searchPages,
} from "./search-pages";
import { createWasmCoreInProcess, hasWasmCore } from "./wasm-core-in-process";

const websiteFolder = join(import.meta.dir, "..", "..");
const repositoryRoot = join(websiteFolder, "..");

/** DBML is read by the WebAssembly core alone, which a laptop without a Rust build does not have. */
const canBeRead = ({ format }: SearchPageExample) => format === "ddl" || hasWasmCore;

/** The example as the app reads it from its link: a new diagram with the text imported. */
async function readByCore({ format, dialect, text }: SearchPageExample) {
  const core = format === "ddl" ? createTypescriptCore() : await createWasmCoreInProcess();
  const client = new CoreClient(inProcessTransport(core));
  try {
    await client.request("new", { name: messages.newDiagramDialog.defaultName, dialect });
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
    const diagram = JSON.parse(new TextDecoder().decode(saved.bytes)) as Diagram;
    return { reading, diagram, schema: diagram.schema };
  } finally {
    client.close();
  }
}

/** A column's type as the canvas shows it: `int unsigned`, `enum('held','paid')`. */
function shownType({ type, unsigned }: Column, enumNames: ReadonlyMap<string, string>): string {
  if ("values" in type && type.values) {
    return `${type.name}(${type.values.map((value) => `'${value}'`).join(",")})`;
  }
  return `${columnTypeText(type, enumNames)}${unsigned ? " unsigned" : ""}`;
}

/** Everything a page says in its own words, without names, commands and the example's text. */
function textsOf(searchPage: SearchPage): string[] {
  const { example, exampleText, steps, limits, questions, docsPages } = searchPage;
  return [
    searchPage.description,
    searchPage.heading,
    searchPage.intro,
    searchPage.ownStart.label,
    example.title,
    example.description,
    example.text,
    ...(exampleText === undefined ? [] : [exampleText.title, exampleText.description]),
    steps.title,
    steps.description,
    ...steps.steps.flatMap((step) => [step.title, step.description]),
    searchPage.questionsTitle,
    limits.title,
    limits.description,
    limits.keptTitle,
    ...limits.kept,
    limits.leftOutTitle,
    ...limits.leftOut,
    ...questions.flatMap(({ question, answer }) => [question, answer]),
    ...docsPages.map(({ label }) => label),
  ];
}

/** The sentences of a text, in lower case and without the signs around them. */
function sentencesOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[.?!:;]\s+/)
    .map((sentence) => sentence.replace(/[.?!:;]$/, "").trim())
    .filter((sentence) => sentence.split(/\s+/).length >= 4);
}

// The checks above skip DBML on a laptop without the modules; CI always has them.
test.skipIf(!process.env.CI)("the WebAssembly core is there to read the DBML examples", () => {
  expect(hasWasmCore).toBe(true);
});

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

  test.skipIf(!canBeRead(example))(
    `${searchPage.path} draws what the app reads from its example`,
    async () => {
      const { reading, schema } = await readByCore(example);
      expect(reading.warnings.map(({ message }) => message)).toEqual(example.importLog ?? []);
      expect(reading.skipped).toEqual([]);

      const enumNames = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum.name]));
      const schemaNames = new Map(schema.schemas.map(({ id, name }) => [id, name]));
      const shownName = ({ name, schema_id }: { name: string; schema_id: string | null }) =>
        schema_id === null ? name : `${schemaNames.get(schema_id)}.${name}`;
      const nameOf = ({ table_id, column_ids }: { table_id: string; column_ids: string[] }) => {
        const table = schema.tables.find((candidate) => candidate.id === table_id);
        const column = table?.columns.find((candidate) => candidate.id === column_ids[0]);
        return `${table && shownName(table)}.${column?.name}`;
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
          shownName(table),
          table.columns.map((column) => ({
            name: column.name,
            type: shownType(column, enumNames),
            key: primaryKeyColumnIds(table).includes(column.id)
              ? ("primary" as const)
              : foreignKeys.has(`${shownName(table)}.${column.name}`)
                ? ("foreign" as const)
                : null,
          })),
        ]),
      );
      expect(drawnTables).toEqual(readTables);

      const readGroups = schema.groups.map(({ id, name }) => ({
        name,
        tableNames: schema.tables.filter((table) => table.group_id === id).map(shownName),
      }));
      expect((example.groups ?? []).map(({ name, tableNames }) => ({ name, tableNames }))).toEqual(
        readGroups,
      );
      expect((example.notes ?? []).map(({ text }) => text)).toEqual(
        schema.notes.map(({ content }) => content),
      );
    },
  );

  test(`${searchPage.path} keeps its diagram on the board`, () => {
    for (const { left, width, top } of example.tables) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(exampleBoard.width);
    }
    for (const { tableNames, left, top, width, height } of example.groups ?? []) {
      expect(left + width).toBeLessThanOrEqual(exampleBoard.width);
      expect(top + height).toBeLessThanOrEqual(exampleBoard.height);
      for (const table of example.tables) {
        const isInside = table.left > left && table.left + table.width < left + width;
        expect(isInside, `${table.name} inside the group`).toBe(tableNames.includes(table.name));
      }
    }
    for (const relationship of example.relationships) {
      const { path } = relationshipLine(relationship, example.tables);
      expect(path).toStartWith("M");
      expect(path).not.toContain("NaN");
    }
  });
}

test("the migration is what the app exports for the example's second table", async () => {
  const { example, exampleText } = searchPageById("laravel-migration-generator");
  const { diagram } = await readByCore(example);
  const { content } = laravelExporter.write({
    document: diagram,
    wholeDocument: diagram,
    options: {},
    exportedAt: Date.UTC(2027, 0, 2),
  });
  const files = typeof content === "string" ? [] : [...content];
  expect(files).toHaveLength(2);
  expect(files[0]?.path).toEndWith("_create_venues_table.php");
  expect(files[1]?.path).toStartWith("database/migrations/");
  expect(files[1]?.path).toEndWith(`_${exampleText?.fileName}`);
  expect(files[1]?.text).toBe(exampleText!.text);
});

test("the prompt is the app's own, for the answer's database, with a request at its end", () => {
  const { example, exampleText } = searchPageById("ai-er-diagram");
  const appPrompt = writePrompt("ddl", example.dialect, `${siteAddress}/app/`);
  const text = exampleText!.text;
  expect(text).toStartWith(appPrompt);
  const request = text.slice(appPrompt.length);
  expect(request).toMatch(/^\S.*\.$/);
  expect(exampleText!.description).toContain(request);
  // The answer follows the prompt's rules: no comments, no indentation, and short enough for a link.
  expect(example.text).not.toMatch(/--|^\s/m);
  const link = writeLink("ddl", example.dialect, `${siteAddress}/app/`, example.text);
  expect(link.length).toBeLessThanOrEqual(longestChatLinkLength);
});

test("no two search pages have an address, a title, a description or a heading in common", () => {
  for (const field of ["id", "path", "name", "title", "description", "heading"] as const) {
    expect(new Set(searchPages.map((searchPage) => searchPage[field])).size).toBe(
      searchPages.length,
    );
  }
});

test("no two search pages share a paragraph, a list entry or a sentence", () => {
  const pagesOfText = new Map<string, Set<string>>();
  for (const searchPage of searchPages) {
    for (const text of textsOf(searchPage)) {
      for (const part of [text.toLowerCase(), ...sentencesOf(text)]) {
        pagesOfText.set(part, (pagesOfText.get(part) ?? new Set()).add(searchPage.id));
      }
    }
  }
  const sharedTexts = [...pagesOfText].filter(([, pageIds]) => pageIds.size > 1);
  expect(sharedTexts.map(([text, pageIds]) => `${[...pageIds].join(", ")}: ${text}`)).toEqual([]);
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
