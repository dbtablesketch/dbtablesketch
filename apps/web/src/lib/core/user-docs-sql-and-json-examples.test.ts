// The SQL, the diagram file, the links with a schema and the requests to the API in the user docs
// (`docs/wiki/`), read by the core the app uses, as `user-docs-dbml-examples.test.ts` does for DBML.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

import { readLinkChanges } from "#lib/features/diagram-links/link-changes.ts";

import type { CoreClient } from "./core-client";
import { startCoreWorker } from "./start-core-worker";

const wikiFolder = fileURLToPath(new URL("../../../../../docs/wiki/", import.meta.url));

/** The code blocks of a language on a page, without the indentation of a list they stand in. */
function examplesOn(page: string, language: string): string[] {
  const source = readFileSync(`${wikiFolder}${page}`, "utf8");
  const blocks = source.matchAll(
    new RegExp(`^( *)\`\`\`${language}\n([\\s\\S]*?)^ *\`\`\`$`, "gm"),
  );
  return [...blocks].map((block) => block[2]!.replaceAll(new RegExp(`^${block[1]}`, "gm"), ""));
}

const bytesOf = (text: string) => new TextEncoder().encode(text).slice().buffer;

async function withCore(use: (client: CoreClient) => Promise<void>): Promise<void> {
  const client = startCoreWorker();
  try {
    await use(client);
  } finally {
    client.close();
  }
}

async function expectSqlIsRead(text: string, expected: { tables: number; relationships: number }) {
  await withCore(async (client) => {
    await client.request("new", { name: "Docs", dialect: "postgresql" });
    const read = await client.request("import.parse", { bytes: bytesOf(text) });
    expect(read).toMatchObject({
      format: "sql",
      dialect: "postgresql",
      stats: expected,
      warnings: [],
      skipped: [],
    });
  });
}

test("WS-03.4 the SQL of Getting started is read without a warning", async () => {
  const examples = examplesOn("getting-started.md", "sql");
  expect(examples).toHaveLength(1);
  await expectSqlIsRead(examples[0]!, { tables: 2, relationships: 1 });
}, 60_000);

test("WS-03.4 the link with SQL in Links and tools holds one table", async () => {
  const link = examplesOn("editor/links-and-tools.md", "text").find((text) =>
    text.includes("#ddl="),
  );
  const sql = decodeURIComponent(link!.trim().split("#ddl=")[1]!);
  await expectSqlIsRead(sql, { tables: 1, relationships: 0 });
}, 60_000);

test("WS-03.4 the SQL formatter writes what Links and tools shows", async () => {
  const [written, formatted] = examplesOn("editor/links-and-tools.md", "sql");
  await withCore(async (client) => {
    const result = await client.request("sql.format", { text: written!, dialect: "postgresql" });
    expect(result.text.trim()).toBe(formatted!.trim());
  });
}, 60_000);

test("WS-03.4 the list of changes in Links and tools makes two tables and a relationship", async () => {
  const examples = examplesOn("editor/links-and-tools.md", "json");
  expect(examples).toHaveLength(1);
  const changes = readLinkChanges(examples[0]!);
  if (!changes.ok) {
    throw new Error(changes.message);
  }
  await withCore(async (client) => {
    await client.request("new", { name: "Docs", dialect: "mysql" });
    await client.request("patch.apply", { label: "Docs", ops: changes.operations });
    const summary = await client.request("diagram.summary", {});
    expect(summary).toMatchObject({ tables: 2, relationships: 1 });
  });
}, 60_000);

test("WS-03.4 the file of Diagram file format opens, and is saved again as it stands", async () => {
  const examples = examplesOn("reference/file-format.md", "json");
  expect(examples).toHaveLength(1);
  const file = JSON.parse(examples[0]!) as Record<string, unknown>;
  await withCore(async (client) => {
    const opened = await client.request("open", { bytes: bytesOf(examples[0]!) });
    expect(opened).toMatchObject({ warnings: [], read_only: false });
    const { bytes } = await client.request("serialize", {
      format: "dbtablesketch",
      mark_saved: false,
    });
    const saved = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    expect({ ...saved, meta: null }).toEqual({ ...file, meta: null });
  });
}, 60_000);

test("WS-03.4 the diagram that API tokens makes has two tables, and its view is left out", async () => {
  const request = examplesOn("ai-and-programs/api-tokens.md", "json")
    .map((text) => JSON.parse(text) as { dialect?: string; ddl?: string })
    .find((body) => body.ddl !== undefined);
  await withCore(async (client) => {
    await client.request("new", { name: "Docs", dialect: "postgresql" });
    const read = await client.request("import.parse", { bytes: bytesOf(request!.ddl!) });
    expect(read).toMatchObject({
      format: "sql",
      dialect: request!.dialect,
      stats: { tables: 2, relationships: 1 },
      warnings: [],
      skipped: [{ line: 3 }],
    });
  });
}, 60_000);

test("WS-03.4 the change that API tokens proposes adds a column to the table it names", async () => {
  const proposal = examplesOn("ai-and-programs/api-tokens.md", "json")
    .map((text) => JSON.parse(text) as { patch?: { ops: { table_id: string }[] } })
    .find((body) => body.patch !== undefined);
  const { ops } = proposal!.patch!;
  // The table of the page is one that the reader has: here it is made in the same list.
  const table = { id: ops[0]!.table_id, name: "customers" };
  const changes = readLinkChanges(
    JSON.stringify({ ...proposal!.patch, ops: [{ op: "table.add", table }, ...ops] }),
  );
  if (!changes.ok) {
    throw new Error(changes.message);
  }
  await withCore(async (client) => {
    await client.request("new", { name: "Docs", dialect: "postgresql" });
    await client.request("patch.apply", { label: "Docs", ops: changes.operations });
    const summary = await client.request("diagram.summary", {});
    expect(summary).toMatchObject({ tables: 1, columns: 1 });
  });
}, 60_000);
