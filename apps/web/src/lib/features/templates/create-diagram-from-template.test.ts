// A diagram made from a template (TP-01.2), saved in browser storage (IndexedDB from
// fake-indexeddb) and opened by the real core in a worker.
import { readDiagramFile } from "@dbtablesketch/file-format";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import { createDiagramFromTemplate } from "./create-diagram-from-template.ts";
import { diagramTemplates, type DiagramTemplate } from "./diagram-templates.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

function blogTemplate(): DiagramTemplate {
  const template = diagramTemplates.find(({ id }) => id === "blog");
  if (!template) {
    throw new Error("There is no template blog");
  }
  return template;
}

function browserStorage(): BrowserStorage {
  const databaseFactory = new IDBFactory();
  return new BrowserStorage({
    database: sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)),
  });
}

function readDiagram(source: ArrayBuffer | string) {
  const read = readDiagramFile(source);
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

const now = () => "2026-12-27T12:00:00.000Z";

describe("createDiagramFromTemplate", () => {
  test("TP-01.2 choosing Blog saves a diagram of one's own with its name and all its content", async () => {
    const storage = browserStorage();
    const template = blogTemplate();

    const diagramId = await createDiagramFromTemplate({
      template,
      save: (id, bytes, summary) => storage.save(id, bytes, summary),
      now,
    });

    const original = readDiagram(await template.loadDocument());
    const saved = readDiagram(await storage.load(diagramId));
    expect(diagramId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(diagramId).not.toBe(original.id);
    expect(saved).toEqual({
      ...original,
      id: diagramId,
      meta: { ...original.meta, created_at: now(), updated_at: now() },
    });
    expect(await storage.list()).toEqual([
      expect.objectContaining({
        id: diagramId,
        name: "Blog",
        dialect: "postgresql",
        tableCount: template.tableCount,
        savedAt: now(),
      }),
    ]);
  });

  test("TP-01.2 the diagram opens in the core and can be changed", async () => {
    const storage = browserStorage();
    const diagramId = await createDiagramFromTemplate({
      template: blogTemplate(),
      save: (id, bytes, summary) => storage.save(id, bytes, summary),
      now,
    });
    const session = new CoreSession(startCoreWorker());
    sessions.push(session);
    await session.start("test");

    await session.open(await storage.load(diagramId));
    await session.apply("Rename the diagram", [
      { op: "diagram.update", set: { name: "Travel blog" } },
    ]);

    expect(await session.summary()).toMatchObject({ name: "Travel blog", tables: 9 });
  });

  test("TP-01.2 choosing a template again makes another diagram and leaves the first as it is", async () => {
    const storage = browserStorage();
    const chooseBlog = () =>
      createDiagramFromTemplate({
        template: blogTemplate(),
        save: (id, bytes, summary) => storage.save(id, bytes, summary),
        now,
      });
    const firstId = await chooseBlog();
    await storage.rename(firstId, "My changed blog");

    const secondId = await chooseBlog();

    expect(secondId).not.toBe(firstId);
    expect(readDiagram(await storage.load(firstId)).name).toBe("My changed blog");
    expect(readDiagram(await storage.load(secondId)).name).toBe("Blog");
    expect(await storage.list()).toHaveLength(2);
  });

  test("a storage error passes through", async () => {
    const refusal = new StorageError("full", "The browser has no room left.");

    await expect(
      createDiagramFromTemplate({
        template: blogTemplate(),
        save: async () => {
          throw refusal;
        },
        now,
      }),
    ).rejects.toBe(refusal);
  });

  test("a document that cannot be read saves nothing", async () => {
    const savedIds: string[] = [];

    await expect(
      createDiagramFromTemplate({
        template: { loadDocument: async () => "{ not json" },
        save: async (diagramId) => {
          savedIds.push(diagramId);
        },
        now,
      }),
    ).rejects.toThrow("The file is not valid JSON.");
    expect(savedIds).toEqual([]);
  });
});
