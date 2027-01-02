// Changes a chat answered with, imported into the open diagram (AL-01.4), with the real core.
import type { Diagram, Dialect } from "@dbtablesketch/core-protocol";
import { exampleText, linkStart } from "@dbtablesketch/core-protocol/link-prompts";
import { readDiagramFile } from "@dbtablesketch/file-format";
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { withNumberedIds } from "#lib/features/diagram-links/numbered-ids.ts";
import { openDiagramLink } from "#lib/features/diagram-links/open-diagram-link.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { TableCap, TableCapError } from "#lib/state/table-cap.ts";

import { createEditorImportSource } from "./editor-import-source.ts";

const sessions: CoreSession[] = [];

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

async function importSourceOf(session: CoreSession) {
  const index = new DiagramIndex();
  session.onChange((change) => index.applyChange(change));
  await index.load(session);
  return createEditorImportSource({
    session,
    layout: { gridStep: 12 },
    index,
    viewport: { fitTo: () => undefined },
    startSession,
  });
}

function diagramOf(bytes: ArrayBuffer): Diagram {
  const read = readDiagramFile(bytes);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

const openDiagramOf = async (session: CoreSession) =>
  diagramOf(await session.serialize({ markSaved: false }));

async function openedByLink(dialect: Dialect, patchText: string): Promise<Diagram> {
  const link = `${linkStart("patch", dialect, "https://example.com/")}${encodeURIComponent(patchText)}`;
  const result = await openDiagramLink(new URL(link), {
    startSession,
    signal: new AbortController().signal,
  });
  if (!result.ok) {
    throw new Error(result.problem.message);
  }
  return diagramOf(result.opened.file.bytes);
}

/** A table far from the origin, and a change of everything a patch may set of the diagram. */
const wholePatchText = JSON.stringify({
  version: 1,
  ops: [
    { op: "diagram.update", set: { name: "Clinic" } },
    { op: "settings.update", set: { comments_collapsed: true } },
    { op: "dialect.change", dialect: "mysql" },
    {
      op: "table.add",
      table: { id: "posts", name: "posts", columns: [{ id: "c1", name: "id" }] },
      position: { x: 1200, y: 960 },
    },
  ],
});

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("changes imported into the open diagram", () => {
  test.each([
    ["the prompt's example", exampleText("patch", "postgresql")],
    ["places, a name, settings and a database", wholePatchText],
  ])(
    "AL-01.4 an empty diagram takes %s as the link does, as one undo step",
    async (_, patchText) => {
      const session = await startSession();
      await session.create("Untitled diagram", "postgresql");
      const source = await importSourceOf(session);

      const reading = await source.parse(bytesOf(patchText));
      expect(reading.warnings).toEqual([]);
      expect(session.isDirty).toBe(false);
      await source.apply(reading.import_id, "keep_both");

      const imported = await openDiagramOf(session);
      const opened = await openedByLink("postgresql", patchText);
      expect(withNumberedIds(imported)).toEqual(withNumberedIds(opened));
      expect([imported.name, imported.dialect, imported.settings]).toEqual([
        opened.name,
        opened.dialect,
        opened.settings,
      ]);
      expect(session.history.undoLabel).toBe("Import");
      await session.undo();
      expect((await openDiagramOf(session)).schema.tables).toEqual([]);
      expect(session.history.canUndo).toBe(false);
    },
  );

  test("AL-01.4 a diagram with objects only gets more of them, and the log says what is left out", async () => {
    const session = await startSession();
    await session.open(bytesOf(blogFileText));
    const before = await openDiagramOf(session);
    const source = await importSourceOf(session);

    const reading = await source.parse(bytesOf(wholePatchText));
    expect(reading.conflicts).toEqual(["posts"]);
    expect(reading.warnings[0]).toEqual({
      line: null,
      message: expect.stringMatching(/Those of this diagram stay as they are\.$/),
    });
    await source.apply(reading.import_id, "keep_both");

    const after = await openDiagramOf(session);
    expect([after.name, after.dialect, after.settings]).toEqual([
      before.name,
      before.dialect,
      before.settings,
    ]);
    const addedTables = after.schema.tables.slice(before.schema.tables.length);
    expect(after.schema.tables.slice(0, before.schema.tables.length)).toEqual(before.schema.tables);
    expect(addedTables.map(({ name }) => name)).toEqual(["posts_copy"]);
    expect(addedTables[0]?.id).not.toBe("posts");
    await session.undo();
    expect((await openDiagramOf(session)).schema).toEqual(before.schema);
    expect(session.history.canUndo).toBe(false);
  });

  test("AL-01.4 a diagram that got its first table since the changes were read gets more objects", async () => {
    const session = await startSession();
    await session.create("Untitled diagram", "postgresql");
    const source = await importSourceOf(session);
    const reading = await source.parse(bytesOf(exampleText("patch", "postgresql")));

    // As when somebody else adds it to a diagram on a server.
    const firstTable = await session.parseImport(bytesOf("CREATE TABLE visits (id bigint);"));
    await session.applyImport(firstTable.import_id, "keep_both", 12);
    await source.apply(reading.import_id, "keep_both");

    const { schema } = await openDiagramOf(session);
    expect(schema.tables.map(({ name }) => name).sort()).toEqual(["customers", "orders", "visits"]);
    expect([schema.relationships.length, schema.groups.length, schema.notes.length]).toEqual([
      1, 1, 1,
    ]);
    await session.undo();
    expect((await openDiagramOf(session)).schema.tables.map(({ name }) => name)).toEqual([
      "visits",
    ]);
  });

  test("AL-01.4 changes that cannot be read or made say why, and change nothing", async () => {
    const session = await startSession();
    await session.create("Untitled diagram", "mysql");
    const source = await importSourceOf(session);
    const unknownTable = { op: "column.add", table_id: "posts", column: { id: "c1", name: "id" } };
    for (const [text, message] of [
      ['{"ops": [', /^The changes are not valid JSON: /],
      ['{"ops": []}', /^The changes must be written as /],
      ['{"version": 2, "ops": [{}]}', /^These changes were written for another version of the app/],
      [
        JSON.stringify({ ops: [unknownTable] }),
        /^Change 1 could not be made: Table posts does not exist$/,
      ],
    ] as const) {
      await expect(source.parse(bytesOf(text)), text).rejects.toThrow(message);
    }
    expect(session.isDirty).toBe(false);
  });

  test("AL-01.4 PG-02.2 changes with more tables than the playground allows are refused by Import", async () => {
    const session = await startSession();
    await session.create("Untitled diagram", "postgresql");
    session.tableCap = new TableCap(Promise.resolve(1));
    const source = await importSourceOf(session);
    const reading = await source.parse(bytesOf(exampleText("patch", "postgresql")));
    await expect(source.apply(reading.import_id, "keep_both")).rejects.toThrow(TableCapError);
    expect(session.isDirty).toBe(false);
  });
});
