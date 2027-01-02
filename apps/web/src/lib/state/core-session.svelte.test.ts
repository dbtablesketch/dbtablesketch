// CoreSession against the temporary TypeScript core in a real Web Worker.
import { afterEach, describe, expect, test } from "vitest";

import blogFileText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import newerBlogFileText from "../../../../../packages/file-format/fixtures/newer/blog-version-10.dbts.json?raw";
import { CoreRequestError, newObjectId, startCoreWorker } from "#lib/core";

import { Announcer } from "./announcer.svelte.ts";
import { CoreSession } from "./core-session.svelte.ts";
import { DiagramIndex } from "./diagram-index.svelte.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

const sessions: CoreSession[] = [];

async function startedSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  return session;
}

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

describe("CoreSession", () => {
  test("keeps the core's capabilities from hello", async () => {
    const session = await startedSession();
    expect(session.can("open:dbtablesketch")).toBe(true);
    expect(session.can("open:not-a-format")).toBe(false);
  });

  test("opens file bytes without emptying the caller's buffer, and reads the counts", async () => {
    const session = await startedSession();
    const bytes = bytesOf(blogFileText);
    const blog = JSON.parse(blogFileText) as { id: string; schema: { tables: unknown[] } };

    const opened = await session.open(bytes);

    expect(bytes.byteLength).toBeGreaterThan(0);
    expect(opened.read_only).toBe(false);
    expect(session.documentId).toBe(blog.id);
    expect(session.isReadOnly).toBe(false);
    expect(session.counts.tables).toBe(blog.schema.tables.length);
    expect(session.isDirty).toBe(false);
  });

  test("PF-04.1 a diagram read in parts is the one read whole, also with a change meanwhile", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    const whole = await session.renderScope("all");
    expect(session.counts.tables).toBeGreaterThan(1);
    expect(await session.renderInParts(1)).toEqual(whole);

    const table = whole.find((data) => data.kind === "table")!;
    const reading = session.renderInParts(1);
    await session.apply("Move the table", [
      { op: "layout.move", moves: [{ id: table.id, x: 4000, y: 3000 }] },
    ]);
    // Never some tables from before the change and some from after it.
    expect(await reading).toEqual(await session.renderScope("all"));
  });

  test("RT-01.2 the name, the database and the settings follow a change that is not one's own", async () => {
    const client = startCoreWorker();
    const session = new CoreSession(client);
    sessions.push(session);
    await session.start("test");
    await session.open(bytesOf(blogFileText));

    const ops = [
      { op: "diagram.update" as const, set: { name: "Corner shop" } },
      { op: "settings.update" as const, set: { comments_collapsed: true } },
    ];
    await client.request("apply", { label: "Not this session's", merge_key: null, ops });
    await expect.poll(() => session.diagramName).toBe("Corner shop");
    expect(session.areCommentsCollapsed).toBe(true);
  });

  test("DM-12.1 DM-12.3 the session knows the lock on opening, after locking and when it comes from outside", async () => {
    const client = startCoreWorker();
    const session = new CoreSession(client);
    sessions.push(session);
    await session.start("test");
    await session.open(bytesOf(blogFileText));
    expect(session.isDiagramLocked).toBe(false);

    await session.apply("Diagram locked", [{ op: "diagram.lock", locked: true }]);
    expect(session.isDiagramLocked).toBe(true);
    // The announcer clears its message and sets the new one on the next turn.
    await expect.poll(() => session.announcer.message).toBe("Diagram locked");
    const lockedBytes = await session.serialize();

    const ops = [{ op: "diagram.lock" as const, locked: false }];
    await client.request("apply", { label: "Not this session's", merge_key: null, ops });
    await expect.poll(() => session.isDiagramLocked).toBe(false);

    await session.open(lockedBytes);
    expect(session.isDiagramLocked).toBe(true);
    expect(session.isReadOnly).toBe(false);
  });

  test("DM-12.6 a change that is on its way when somebody else locks is told, and the lock is known", async () => {
    const client = startCoreWorker();
    const session = new CoreSession(client);
    sessions.push(session);
    await session.start("test");
    await session.open(bytesOf(blogFileText));
    const lockedOut: unknown[] = [];
    session.onLockedOut = (label, operations) => void lockedOut.push([label, operations]);

    const ops = [{ op: "diagram.lock" as const, locked: true }];
    const locking = client.request("apply", { label: "Theirs", merge_key: null, ops });
    const rename = [{ op: "diagram.update" as const, set: { name: "Corner shop" } }];
    await expect(session.apply("Rename diagram", rename)).rejects.toMatchObject({ code: "locked" });
    await locking;
    expect(lockedOut).toEqual([["Rename diagram", rename]]);
    await expect.poll(() => session.isDiagramLocked).toBe(true);
    expect(session.diagramName).toBe("Blog");
  });

  test("CM-03.6 the joined columns are read once, and again when a relationship changes", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    const { schema } = JSON.parse(blogFileText) as {
      schema: { tables: { id: string }[]; relationships: { id: string }[] };
    };

    const first = session.joinedColumns();
    expect((await first).map(({ id }) => id).sort()).toEqual(
      schema.relationships.map(({ id }) => id).sort(),
    );

    await session.apply("Rename table", [
      { op: "table.update", id: schema.tables[0]!.id, set: { name: "renamed" } },
    ]);
    expect(session.joinedColumns()).toBe(first);

    const removedId = schema.relationships[0]!.id;
    await session.apply("Delete relationship", [{ op: "relationship.delete", id: removedId }]);
    const withoutRemoved = await session.joinedColumns();
    expect(withoutRemoved.map(({ id }) => id)).not.toContain(removedId);

    await session.undo();
    expect((await session.joinedColumns()).map(({ id }) => id)).toContain(removedId);
  });

  test("the diagram's name and dialect follow the core through a rename, undo and redo", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    expect(session.diagramName).toBe("Blog");
    expect(session.dialect).toBe("postgresql");

    await session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: "Company blog" } },
    ]);
    expect(session.diagramName).toBe("Company blog");

    await session.undo();
    expect(session.diagramName).toBe("Blog");

    await session.redo();
    expect(session.diagramName).toBe("Company blog");
  });

  test("AI-08.3 reviewed changes are applied as one step, and not once they are others", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    const textOf = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);
    const [table] = (JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }).schema
      .tables;
    const ops = [
      { op: "table.update" as const, id: table!.id, set: { name: "people" } },
      { op: "table.add" as const, table: { id: "tags", name: "tags" } },
    ];
    let sentCode = 0;
    session.codeWriter = {
      isAhead: true,
      errorCount: 0,
      sendNow: () => void (sentCode += 1),
      whenSent: async () => void (sentCode += 1),
    };

    const review = await session.reviewPatch({ ops, gives_ids: true, snap_step: 20 });
    expect(sentCode).toBe(1);
    expect(review.added.map(({ name }) => name)).toEqual(["tags"]);
    expect(textOf(await session.serialize({ markSaved: false }))).toBe(blogFileText);
    sentCode = 0;

    await session.applyReviewed("Apply changes", review, 20);
    expect(sentCode).toBe(1);
    session.codeWriter = null;
    expect(session.history.undoLabel).toBe("Apply changes");
    const contentOf = (bytes: ArrayBuffer) => {
      const { schema, layout } = JSON.parse(textOf(bytes)) as {
        schema: unknown;
        layout: unknown;
      };
      return { schema, layout };
    };
    expect(contentOf(await session.serialize({ markSaved: false }))).toEqual(
      contentOf(review.bytes),
    );
    await session.undo();
    expect(session.history.canUndo).toBe(false);

    // Another name of the diagram is in no list; another name of the table is.
    await session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: "Company blog" } },
    ]);
    await session.apply("Rename table", [
      { op: "table.update", id: table!.id, set: { name: "members" } },
    ]);
    const refusal = await session
      .applyReviewed("Apply changes", review, 20)
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(CoreRequestError);
    expect((refusal as CoreRequestError).code).toBe("conflict");
    expect(session.history.undoLabel).toBe("Rename table");
  });

  test("DC-01.3 the docs read the document without waiting for typed code, and it stays unsaved", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    await session.apply("Rename diagram", [
      { op: "diagram.update", set: { name: "Company blog" } },
    ]);
    const waits: string[] = [];
    session.codeWriter = {
      isAhead: true,
      errorCount: 0,
      sendNow: () => {},
      whenSent: async () => void waits.push("waited"),
    };
    await session.serialize({ markSaved: false, waitsForCode: false });
    expect(waits).toEqual([]);
    await session.serialize({ markSaved: false });
    expect(waits).toEqual(["waited"]);
    session.codeWriter = null;
    expect(session.isDirty).toBe(true);
  });

  test("serialize gives the file back byte for byte", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    expect(new TextDecoder().decode(await session.serialize())).toBe(blogFileText);
  });

  test("a file from a newer format version opens read-only with its warning", async () => {
    const session = await startedSession();
    await session.open(bytesOf(newerBlogFileText));
    expect(session.isReadOnly).toBe(true);
    expect(session.warnings.join(" ")).toContain("read-only");
  });

  test("bytes that are not a diagram are refused with the core's error", async () => {
    const session = await startedSession();
    await expect(session.open(bytesOf("not json"))).rejects.toBeInstanceOf(CoreRequestError);
    expect(session.documentId).toBeNull();
  });

  test("a new diagram starts empty and clean", async () => {
    const session = await startedSession();
    const documentId = await session.create("Shop", "mysql");
    expect(session.documentId).toBe(documentId);
    expect(session.counts).toEqual({ tables: 0, columns: 0, relationships: 0 });
    expect(session.isDirty).toBe(false);
  });

  test("PF-01.1 the light index is asked for once on open and then patched by every change, undo and redo", async () => {
    const client = startCoreWorker();
    const sendRequest = client.request.bind(client);
    let indexRequests = 0;
    client.request = ((type, payload) => {
      if (type === "index.get") {
        indexRequests += 1;
      }
      return sendRequest(type, payload);
    }) as typeof client.request;
    const session = new CoreSession(client);
    sessions.push(session);
    await session.start("test");
    const index = new DiagramIndex();
    session.onChange((change) => index.applyChange(change));

    await session.open(bytesOf(blogFileText));
    await index.load(session);
    const tagsId = newObjectId();
    await session.apply("Add table", [
      { op: "table.add", table: { id: tagsId, name: "tags" }, position: { x: 900, y: 0 } },
    ]);
    await session.apply("Rename table", [
      { op: "table.update", id: tagsId, set: { name: "labels" } },
    ]);
    await session.apply("Move table", [
      { op: "layout.move", moves: [{ id: tagsId, x: 1200, y: 300 }] },
    ]);
    await session.undo();
    await session.redo();

    expect(indexRequests).toBe(1);
    expect(index.get(tagsId)).toMatchObject({ name: "labels", x: 1200, y: 300 });
    const freshEntries = await session.objectIndex();
    expect(index.entries).toEqual(new Map(freshEntries.map((entry) => [entry.id, entry])));
  });
});

describe("CoreSession announcements", () => {
  /** An announcer that keeps every message it is asked to say, in order. */
  class RecordingAnnouncer extends Announcer {
    said: string[] = [];

    override say(message: string): void {
      this.said.push(message);
      super.say(message);
    }
  }

  async function announcingSession(): Promise<{
    session: CoreSession;
    announcer: RecordingAnnouncer;
    tableId: string;
  }> {
    const announcer = new RecordingAnnouncer();
    const session = new CoreSession(startCoreWorker(), announcer);
    sessions.push(session);
    await session.start("test");
    await session.open(bytesOf(blogFileText));
    const tableId = newObjectId();
    await session.apply("Table tags added", [
      { op: "table.add", table: { id: tableId, name: "tags" }, position: { x: 900, y: 0 } },
    ]);
    announcer.said = [];
    return { session, announcer, tableId };
  }

  test("TH-04.3 an applied change is announced by its undo label", async () => {
    const { session, announcer, tableId } = await announcingSession();
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    expect(announcer.said).toEqual(["Rename table tags to labels"]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(announcer.message).toBe("Rename table tags to labels");
  });

  test("TH-04.3 a nudge run is announced once", async () => {
    const { session, announcer, tableId } = await announcingSession();
    for (const x of [912, 924, 936]) {
      await session.apply(
        "Move table tags",
        [{ op: "layout.move", moves: [{ id: tableId, x, y: 0 }] }],
        "nudge:1",
      );
    }
    expect(announcer.said).toEqual(["Move table tags"]);
    // A new run says it again, and so does any change between two runs.
    await session.apply(
      "Move table tags",
      [{ op: "layout.move", moves: [{ id: tableId, x: 948, y: 0 }] }],
      "nudge:2",
    );
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    await session.apply(
      "Move table labels",
      [{ op: "layout.move", moves: [{ id: tableId, x: 960, y: 0 }] }],
      "nudge:2",
    );
    expect(announcer.said).toEqual([
      "Move table tags",
      "Move table tags",
      "Rename table tags to labels",
      "Move table labels",
    ]);
  });

  test("SE-04.1 a redo right after an undo waits for it, and one too many does nothing", async () => {
    const session = await startedSession();
    await session.open(bytesOf(blogFileText));
    const nameBefore = session.diagramName;
    await session.apply("Rename diagram", [{ op: "diagram.update", set: { name: "Renamed" } }]);

    const undoing = session.undo();
    await expect.poll(() => session.isTurnPending).toBe(true);
    // Nothing says yet that there is a redo.
    expect(session.history.canRedo).toBe(false);
    await Promise.all([undoing, session.redo(), session.redo()]);
    expect(session.diagramName).toBe("Renamed");
    expect(session.history).toMatchObject({ canUndo: true, canRedo: false });

    await session.undo();
    expect(session.diagramName).toBe(nameBefore);
  });

  test("TH-04.3 undo and redo are announced", async () => {
    const { session, announcer, tableId } = await announcingSession();
    await session.apply("Rename table tags to labels", [
      { op: "table.update", id: tableId, set: { name: "labels" } },
    ]);
    await session.undo();
    await session.redo();
    expect(announcer.said).toEqual([
      "Rename table tags to labels",
      "Undone: Rename table tags to labels",
      "Redone: Rename table tags to labels",
    ]);
  });
});
