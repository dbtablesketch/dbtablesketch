// An agent's schema put in the open, empty diagram (MC-08.5), with the real core in a worker.
import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { afterEach, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { createEditorImportSource } from "#lib/features/import-export/editor-import-source.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { TableCap } from "#lib/state/table-cap.ts";

import type { PageWithDiagram } from "./agent-tool.ts";
import { fillEmptyDiagram } from "./fill-empty-diagram.ts";
import type { SchemaInput } from "./schema-input.ts";

const sessions: CoreSession[] = [];
const { signal } = new AbortController();

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

/** An editor on a new diagram; `page` is what it gives the tool. */
async function openEditor(dialect: Dialect = "postgresql") {
  const session = await startSession();
  await session.create("Untitled diagram", dialect);
  const index = new DiagramIndex();
  session.onChange((change) => index.applyChange(change));
  await index.load(session);
  const reportReading = vi.fn<PageWithDiagram["reportReading"]>();
  const page: PageWithDiagram = {
    name: "diagram",
    isShown: () => true,
    isFillable: () => true,
    isChangeable: () => true,
    changeReview: {
      isOpen: false,
      reviewed: null,
      show: () => Promise.resolve({ outcome: "closed" }),
      close: () => undefined,
    },
    dialect: () => dialect,
    reader: session,
    importSource: createEditorImportSource({
      session,
      layout: { gridStep: 12 },
      index,
      viewport: { fitTo: () => undefined },
      startSession,
    }),
    reportReading,
  };
  return { session, page, reportReading };
}

async function diagramOf(session: CoreSession): Promise<Diagram> {
  const read = readDiagramFile(await session.serialize({ markSaved: false }));
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

const tableNames = async (session: CoreSession) =>
  (await diagramOf(session)).schema.tables.map(({ name }) => name).sort();

const patchOf = (...operations: object[]) => JSON.stringify({ ops: operations });
const usersTable = { op: "table.add", table: { id: "users", name: "users" } };
const postsTable = { op: "table.add", table: { id: "posts", name: "posts" } };
const twoTables: Record<SchemaInput["kind"], string> = {
  ddl: "CREATE TABLE users (id bigint PRIMARY KEY);\nCREATE TABLE posts (id bigint PRIMARY KEY);",
  dbml: "Table users {\n  id int [pk]\n}\n\nTable posts {\n  id int [pk]\n}\n",
  patch: patchOf(usersTable, postsTable),
};
const schemaOf = (kind: SchemaInput["kind"], text = twoTables[kind]): SchemaInput => ({
  kind,
  text,
  dialect: null,
});

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

test.each(["ddl", "dbml", "patch"] as const)(
  "MC-08.5 an empty diagram takes %s as one undo step",
  async (kind) => {
    const { session, page, reportReading } = await openEditor();
    const opened = await fillEmptyDiagram(page, schemaOf(kind), signal);
    expect(opened).toMatchObject({ isNewDiagram: false, tableCount: 2, dialect: "postgresql" });
    expect(await tableNames(session)).toEqual(["posts", "users"]);
    expect(reportReading).toHaveBeenCalledOnce();
    await session.undo();
    expect(await tableNames(session)).toEqual([]);
    expect(session.history.canUndo).toBe(false);
  },
);

test("MC-08.5 a diagram with one note and no table is not empty", async () => {
  const { session, page } = await openEditor();
  const note = { op: "note.add", note: { id: "note", content: "Later" } };
  await fillEmptyDiagram(page, schemaOf("patch", patchOf(note)), signal);
  await expect(fillEmptyDiagram(page, schemaOf("ddl"), signal)).rejects.toMatchObject({
    code: "not_empty",
    message: expect.stringContaining("suggest_changes"),
  });
  expect(await tableNames(session)).toEqual([]);
});

test("MC-08.5 an object somebody else adds while the schema is read stops it", async () => {
  const { session, page } = await openEditor();
  const { importSource } = page;
  const parse: typeof importSource.parse = async (...input) => {
    const reading = await importSource.parse(...input);
    const theirs = await session.parseImport(
      new TextEncoder().encode("CREATE TABLE visits (id bigint);").buffer as ArrayBuffer,
    );
    await session.applyImport(theirs.import_id, "keep_both", 12);
    return reading;
  };
  const pageOfTwo = { ...page, importSource: { ...importSource, parse } };
  await expect(fillEmptyDiagram(pageOfTwo, schemaOf("ddl"), signal)).rejects.toMatchObject({
    code: "not_empty",
  });
  expect(await tableNames(session)).toEqual(["visits"]);
});

test("MC-08.5 nothing is added once the tool is gone or the person may not edit", async () => {
  const { session, page } = await openEditor();
  await expect(fillEmptyDiagram(page, schemaOf("ddl"), AbortSignal.abort())).rejects.toMatchObject({
    code: "tool_gone",
  });
  await expect(
    fillEmptyDiagram({ ...page, isFillable: () => false }, schemaOf("ddl"), signal),
  ).rejects.toMatchObject({ code: "tool_gone" });
  expect(session.isDirty).toBe(false);
});

test.each([
  ["DBML with a mistake", "dbml", "Table users {\n  id int [pk\n}", /^Line \d+, column \d+: /],
  ["SQL without a table", "ddl", "DROP TABLE users;", /^Nothing to import/],
  ["a text that is no change", "patch", "CREATE TABLE users (id int);", /^The changes are not/],
  [
    "a change that cannot be made",
    "patch",
    patchOf(usersTable, { op: "column.add", table_id: "gone", column: { id: "a", name: "a" } }),
    /^Change 2 could not be made: Table gone does not exist/,
  ],
] as const)("MC-08.5 %s says why and adds nothing", async (_, kind, text, reason) => {
  const { session, page, reportReading } = await openEditor();
  await expect(fillEmptyDiagram(page, schemaOf(kind, text), signal)).rejects.toMatchObject({
    code: "not_opened",
    message: expect.stringMatching(reason),
  });
  expect(session.isDirty).toBe(false);
  expect(reportReading).not.toHaveBeenCalled();
});

test("MC-08.5 PG-02.2 more tables than the playground allows are refused", async () => {
  const { session, page } = await openEditor();
  session.tableCap = new TableCap(Promise.resolve(1));
  for (const kind of ["ddl", "patch"] as const) {
    await expect(fillEmptyDiagram(page, schemaOf(kind), signal)).rejects.toMatchObject({
      code: "not_opened",
    });
  }
  expect(session.isDirty).toBe(false);
});
