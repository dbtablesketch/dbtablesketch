// Recovery drafts (PG-08.3): the store, and the debounced writer the editor calls after every
// change.
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { openBrowserDatabase, sharedDatabaseConnection } from "./browser-database.ts";
import {
  DraftWriter,
  RecoveryDrafts,
  type BrowserCopyBase,
  type RecoveryDraft,
} from "./recovery-drafts.ts";
import { StorageError } from "./storage-adapter.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer): string {
  return new TextDecoder().decode(bytes);
}

describe("RecoveryDrafts", () => {
  test("a written draft is read back after the page is opened again, until it is removed", async () => {
    const databaseFactory = new IDBFactory();
    const openDrafts = () =>
      new RecoveryDrafts(sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)));
    await openDrafts().write({
      diagramId: "blog",
      bytes: bytesOf("unsaved"),
      writtenAt: "2026-11-30T10:00:00.000Z",
    });

    const draft = await openDrafts().read("blog");
    expect(draft && textOf(draft.bytes)).toBe("unsaved");
    expect(draft?.writtenAt).toBe("2026-11-30T10:00:00.000Z");
    expect(await openDrafts().read("other")).toBeNull();

    await openDrafts().remove("blog");
    expect(await openDrafts().read("blog")).toBeNull();
  });
});

describe("the drafts of large diagrams", () => {
  const largeDraft = (writtenAt = "2026-12-26T10:00:00.000Z"): RecoveryDraft => ({
    diagramId: "large",
    bytes: new ArrayBuffer(1_000_000),
    writtenAt,
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Drafts with a worker whose writes end when the test says so. */
  function draftsWithWorker({ isReady = true, visibilityState = "visible" } = {}) {
    vi.stubGlobal("document", { visibilityState });
    const databaseFactory = new IDBFactory();
    const steps: string[] = [];
    let endWrite: (error?: StorageError) => void = () => {};
    const drafts = new RecoveryDrafts(
      sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory, "drafts-database")),
      {
        isReady: async () => isReady,
        write: (databaseName, draft) => {
          steps.push(`${databaseName}: ${draft.diagramId}`);
          return new Promise((resolve, reject) => {
            endWrite = (error) => {
              steps.push("written");
              if (error) {
                reject(error);
              } else {
                resolve();
              }
            };
          });
        },
      },
    );
    return { drafts, steps, endWrite: (error?: StorageError) => endWrite(error) };
  }

  test("CM-03.6 PG-08.3 a large draft is written by the draft worker, and a removal waits for it", async () => {
    const { drafts, steps, endWrite } = draftsWithWorker();
    const written = drafts.writeAndGiveAway(largeDraft());
    const removed = drafts.remove("large").then(() => steps.push("removed"));
    await vi.waitFor(() => expect(steps).toEqual(["drafts-database: large"]));
    endWrite();
    await Promise.all([written, removed]);
    expect(steps).toEqual(["drafts-database: large", "written", "removed"]);
  });

  test("PG-19.1 what a draft was made from counts as well, and stays with the page", async () => {
    const { drafts, steps, endWrite } = draftsWithWorker();
    const base = { savedAt: "2026-12-26T09:00:00.000Z", bytes: new ArrayBuffer(600_000) };
    const draft = { ...largeDraft(), bytes: new ArrayBuffer(600_000), base };
    const written = drafts.writeAndGiveAway(draft);
    await vi.waitFor(() => expect(steps).toEqual(["drafts-database: large"]));
    endWrite();
    await written;
    expect(base.bytes.byteLength).toBe(600_000);
  });

  test("PG-19.1 without room for what it was made from a draft is stored alone", async () => {
    const database = await openBrowserDatabase(new IDBFactory());
    const put = vi.spyOn(
      Object.getPrototypeOf(database.transaction("recoveryDrafts").objectStore("recoveryDrafts")),
      "put",
    );
    put.mockImplementationOnce(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    const drafts = new RecoveryDrafts(async () => database);
    const base = { savedAt: null, bytes: bytesOf("base") };
    const draft = {
      diagramId: "blog",
      bytes: bytesOf("draft"),
      writtenAt: "2026-12-26T10:00:00.000Z",
    };
    await drafts.write({ ...draft, base });
    expect(await drafts.read("blog")).toEqual(draft);
    await drafts.write({ ...draft, base });
    expect(await drafts.read("blog")).toEqual({ ...draft, base });
    put.mockRestore();
  });

  test("PG-08.3 a large draft the worker cannot store fails with its problem, and the next is written", async () => {
    const { drafts, steps, endWrite } = draftsWithWorker();
    const written = drafts.writeAndGiveAway(largeDraft());
    const problem = expect(written).rejects.toMatchObject({ problem: "full" });
    await vi.waitFor(() => expect(steps).toHaveLength(1));
    endWrite(new StorageError("full", "Full"));
    await problem;
    const next = drafts.writeAndGiveAway(largeDraft());
    await vi.waitFor(() => expect(steps).toHaveLength(3));
    endWrite();
    await next;
  });

  test.each([
    { name: "the worker does not start", options: { isReady: false } },
    { name: "the page is hidden", options: { visibilityState: "hidden" } },
  ])("PG-08.3 the page writes a large draft itself when $name", async ({ options }) => {
    const { drafts, steps } = draftsWithWorker(options);
    await drafts.writeAndGiveAway(largeDraft());
    expect(steps).toEqual([]);
    expect((await drafts.read("large"))?.bytes.byteLength).toBe(1_000_000);
  });
});

describe("DraftWriter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function writerWithMemory(options: { failWrites?: boolean } = {}) {
    const written: RecoveryDraft[] = [];
    const problems: StorageError[] = [];
    let documentText = "version 1";
    const writer = new DraftWriter({
      diagramId: "blog",
      drafts: {
        writeAndGiveAway: async (draft) => {
          if (options.failWrites) {
            throw new DOMException("Full", "QuotaExceededError");
          }
          written.push(draft);
        },
      },
      readDocument: async () => bytesOf(documentText),
      delayMilliseconds: 1000,
      onProblem: (problem) => problems.push(problem),
      now: () => "2026-11-30T10:00:00.000Z",
    });
    return {
      writer,
      written,
      problems,
      change(text: string) {
        documentText = text;
        writer.schedule();
      },
    };
  }

  test("PG-08.3 writes one draft shortly after the last of a burst of changes", async () => {
    const { written, change } = writerWithMemory();
    change("version 2");
    await vi.advanceTimersByTimeAsync(500);
    change("version 3");
    await vi.advanceTimersByTimeAsync(999);
    expect(written).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(written.map((draft) => textOf(draft.bytes))).toEqual(["version 3"]);
    expect(written[0]).toMatchObject({ diagramId: "blog", writtenAt: "2026-11-30T10:00:00.000Z" });
  });

  test("PG-19.1 a draft has the saved diagram it was made from, as it was before the document was read", async () => {
    const written: RecoveryDraft[] = [];
    const firstBase = { savedAt: "2026-11-30T09:00:00.000Z", bytes: bytesOf("first") };
    let base: BrowserCopyBase | null = firstBase;
    const writer = new DraftWriter({
      diagramId: "blog",
      drafts: { writeAndGiveAway: async (draft) => void written.push(draft) },
      readBase: () => base,
      readDocument: async () => {
        // A save in between.
        base = null;
        return bytesOf("changed");
      },
    });
    writer.schedule();
    await writer.flush();
    writer.schedule();
    await writer.flush();
    expect(written[0]?.base).toBe(firstBase);
    expect(written[1]).not.toHaveProperty("base");
  });

  test("flush writes a waiting change at once; cancel drops it", async () => {
    const { writer, written, change } = writerWithMemory();
    change("flushed");
    expect(writer.isPending).toBe(true);
    await writer.flush();
    expect(writer.isPending).toBe(false);
    expect(written.map((draft) => textOf(draft.bytes))).toEqual(["flushed"]);

    change("cancelled");
    writer.cancel();
    await vi.advanceTimersByTimeAsync(5000);
    expect(written).toHaveLength(1);
  });

  test("a draft that cannot be written is reported with its storage problem", async () => {
    const { problems, change } = writerWithMemory({ failWrites: true });
    change("version 2");
    await vi.advanceTimersByTimeAsync(1000);
    expect(problems.map((problem) => problem.problem)).toEqual(["full"]);
  });
});
