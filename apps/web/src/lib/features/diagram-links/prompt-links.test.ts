// A chat that follows a prompt to the letter gives a link that opens (AL-01.3): texts encoded by
// the prompts' rules, and the prompts' own examples, opened by the app with the real core.
import { readFileSync } from "node:fs";

import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import {
  driverOfDialect,
  linkStart,
  patchWithKeyOfSeveralColumns,
  writeLink,
  writePrompt,
  type PromptLinkKind,
} from "@dbtablesketch/core-protocol/link-prompts";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { withNumberedIds } from "./numbered-ids.ts";
import { openDiagramLink } from "./open-diagram-link.ts";

const appAddress = "https://example.com/app/";
const dialects = Object.keys(driverOfDialect) as Dialect[];

const sqlFixtures: Record<Dialect, string> = {
  mysql: "shop-mysql.sql",
  mariadb: "mariadb-dump/library.sql",
  postgresql: "shop-postgresql.sql",
  sqlite: "sqlite-schema/library.sql",
  sqlserver: "sqlserver-scripts/generate-scripts.sql",
};

const readSqlFixture = (dialect: Dialect): string =>
  readFileSync(
    new URL(`../../core/ts-core/import/sql/fixtures/${sqlFixtures[dialect]}`, import.meta.url),
    "utf8",
  );

async function openedBy(link: string): Promise<Diagram> {
  const result = await openDiagramLink(new URL(link), {
    startSession: async () => {
      const session = new CoreSession(startCoreWorker());
      await session.start("test");
      return session;
    },
    signal: new AbortController().signal,
  });
  if (!result.ok) {
    throw new Error(result.problem.message);
  }
  expect(result.opened.notice).toBeNull();
  const read = readDiagramFile(result.opened.file.bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

/** The example link of a prompt, taken from the text a person copies. */
function exampleLinkIn(kind: PromptLinkKind, dialect: Dialect): string {
  const start = linkStart(kind, dialect, appAddress);
  const links = writePrompt(kind, dialect, appAddress)
    .split("\n")
    .filter((line) => line.startsWith(start) && line !== start);
  expect(links).toHaveLength(1);
  return links[0]!;
}

describe.each(dialects)("links written by the prompts' rules for %s", (dialect) => {
  test("AL-01.3 a schema in SQL opens as the same schema", async () => {
    const sql = readSqlFixture(dialect);
    const link = writeLink("ddl", dialect, appAddress, sql);
    expect(link.split("#ddl=")[1]).toMatch(/^[A-Za-z0-9.%-]+$/);
    const diagram = await openedBy(link);
    const expected = await openedBy(
      `${linkStart("ddl", dialect, appAddress)}${encodeURIComponent(sql)}`,
    );
    expect(diagram.dialect).toBe(dialect);
    expect(diagram.schema.tables.length).toBeGreaterThan(1);
    expect(withNumberedIds(diagram).schema).toEqual(withNumberedIds(expected).schema);
  });

  test("AL-01.3 a patch keeps every character of its texts", async () => {
    const printable = Array.from({ length: 95 }, (_, place) => String.fromCharCode(32 + place));
    const content = `${printable.join("")}\né 漢 😀 100%25 [a](b) __c__`;
    const patch = { version: 1, ops: [{ op: "note.add", note: { id: "n1", content } }] };
    const diagram = await openedBy(writeLink("patch", dialect, appAddress, JSON.stringify(patch)));
    expect(diagram.dialect).toBe(dialect);
    expect(diagram.schema.notes.map((note) => note.content)).toEqual([content]);
  });

  test("AL-01.3 the example link in the SQL prompt opens", async () => {
    const { dialect: openedDialect, schema } = await openedBy(exampleLinkIn("ddl", dialect));
    expect(openedDialect).toBe(dialect);
    expect(schema.tables.map((table) => table.name).sort()).toEqual(["customers", "orders"]);
    expect(schema.relationships).toHaveLength(1);
  });

  test("AL-01.3 the example link in the patch prompt opens", async () => {
    const { dialect: openedDialect, schema } = await openedBy(exampleLinkIn("patch", dialect));
    expect(openedDialect).toBe(dialect);
    expect(schema.tables.map((table) => table.name)).toEqual(["customers", "orders"]);
    expect(schema.relationships).toHaveLength(1);
    expect(schema.enums).toHaveLength(dialect === "postgresql" ? 1 : 0);
    const [group] = schema.groups;
    expect(group?.name).toBe("Shop");
    expect([...schema.tables, ...schema.notes].map((member) => member.group_id)).toEqual(
      Array.from({ length: 3 }, () => group?.id),
    );
  });

  test("AL-01.3 a primary key of several columns opens as one key, as the prompt writes it", async () => {
    const text = JSON.stringify(patchWithKeyOfSeveralColumns(dialect));
    const { schema } = await openedBy(writeLink("patch", dialect, appAddress, text));
    const [table] = schema.tables;
    expect(table?.columns.map(({ primary_key }) => primary_key)).toEqual([false, false]);
    expect(table?.indexes.map(({ kind }) => kind)).toEqual(["primary"]);
    expect(table?.indexes[0]?.parts.map((part) => "column_id" in part && part.column_id)).toEqual(
      table?.columns.map(({ id }) => id),
    );
  });
});
