// The diagram list's state against an in-memory IndexedDB (fake-indexeddb).
import { readFileSync } from "node:fs";

import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks } from "#lib/storage/file-links.ts";
import { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";

import { DiagramListState } from "./diagram-list-state.svelte.ts";

const blogFileText = readFileSync(
  new URL("../../../../../../packages/file-format/fixtures/valid/blog.dbts.json", import.meta.url),
  "utf8",
);

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** A stored handle as IndexedDB gives it back: here only its kind and name matter. */
function storedHandle<Handle>(kind: "file" | "directory", name: string): Handle {
  return { kind, name } as unknown as Handle;
}

describe("DiagramListState", () => {
  test("PG-09.8 the list knows each linked diagram's folder and file", async () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(new IDBFactory()));
    const storage = new BrowserStorage({ database });
    const fileLinks = new FileLinks(database);
    for (const diagramId of ["orders", "blog", "notes"]) {
      await storage.save(diagramId, bytesOf("{}"), {
        id: diagramId,
        name: diagramId,
        dialect: "postgresql",
        tableCount: 1,
        savedAt: "2026-12-06T12:00:00.000Z",
      });
    }
    await fileLinks.write({
      diagramId: "orders",
      fileHandle: storedHandle("file", "orders.dbts.json"),
      folderHandle: storedHandle("directory", "Projects"),
      fileName: "orders.dbts.json",
      stamp: null,
    });
    await fileLinks.write({
      diagramId: "blog",
      fileHandle: storedHandle("file", "blog.dbts.json"),
      folderHandle: null,
      fileName: "blog.dbts.json",
      stamp: null,
    });

    const list = new DiagramListState(storage, fileLinks);
    await list.load();

    expect(list.linkedFilePaths.get("orders")).toEqual({
      folderName: "Projects",
      fileName: "orders.dbts.json",
    });
    expect(list.linkedFilePaths.get("blog")).toEqual({
      folderName: null,
      fileName: "blog.dbts.json",
    });
    expect(list.linkedFilePaths.has("notes")).toBe(false);

    await list.remove("orders");
    expect(list.linkedFilePaths.has("orders")).toBe(false);
    expect(await fileLinks.read("orders")).toBeNull();

    const withoutLinks = new DiagramListState(storage);
    await withoutLinks.load();
    expect(withoutLinks.diagrams).toHaveLength(2);
    expect(withoutLinks.linkedFilePaths.size).toBe(0);
  });

  test("PG-08.11 the list has the drafts of work never saved, the one changed last first", async () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(new IDBFactory()));
    const storage = new BrowserStorage({ database });
    const drafts = new RecoveryDrafts(database);
    const writeDraft = (diagramId: string, minute: number, more = {}) =>
      drafts.write({
        diagramId,
        bytes: bytesOf(JSON.stringify({ ...JSON.parse(blogFileText), name: diagramId })),
        writtenAt: `2026-12-06T12:0${minute}:00.000Z`,
        ...more,
      });
    await storage.save("saved", bytesOf("{}"), {
      id: "saved",
      name: "saved",
      dialect: "postgresql",
      tableCount: 1,
      savedAt: "2026-12-06T12:00:00.000Z",
    });
    await writeDraft("saved", 5);
    await writeDraft("older", 1);
    await writeDraft("newer", 2);
    await writeDraft("untouched", 3, { isUnchanged: true });
    await writeDraft("broken", 4, { bytes: bytesOf("no diagram") });

    const list = new DiagramListState(storage, null, drafts);
    await list.load();
    expect(list.status).toBe("ready");
    expect(list.diagrams.map(({ id }) => id)).toEqual(["saved"]);
    expect(list.unsavedWork.map(({ id }) => id)).toEqual(["newer", "older"]);
    expect(list.unsavedWork[0]).toMatchObject({
      name: "newer",
      tableCount: 2,
      changedAt: "2026-12-06T12:02:00.000Z",
    });

    await list.discard("newer");
    expect(list.unsavedWork.map(({ id }) => id)).toEqual(["older"]);
    expect(await drafts.read("newer")).toBeNull();
    expect(await drafts.read("saved")).not.toBeNull();
  });

  test("PG-08.11 drafts that cannot be read leave the saved diagrams shown", async () => {
    const database = sharedDatabaseConnection(() => openBrowserDatabase(new IDBFactory()));
    const failure = () => Promise.reject(new Error("blocked"));
    const list = new DiagramListState(new BrowserStorage({ database }), null, {
      idsBeginningWith: failure,
      read: failure,
      remove: failure,
    });
    await list.load();
    expect(list.status).toBe("ready");
    expect(list.unsavedWork).toEqual([]);
  });
});
