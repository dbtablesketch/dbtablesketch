// The storage of the guided tour's page (NV-10.3). The diagrams and the versions have their tests beside
// the browser's (storage/browser-storage.test.ts, storage/version-storage.test.ts).
import { describe, expect, test, vi } from "vitest";

import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { transactionDone, upgradeBrowserDatabase } from "#lib/storage/browser-database.ts";

import { createMemoryDatabase } from "./memory-database.ts";
import { createMemoryAppStorage } from "./memory-storage.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer | null | undefined): string | null {
  return bytes ? new TextDecoder().decode(bytes) : null;
}

describe("the tour's storage", () => {
  test("NV-10.3 keeps a draft until it is removed, and hands out copies", async () => {
    const { recoveryDrafts } = createMemoryAppStorage();
    const bytes = bytesOf("unsaved");
    await recoveryDrafts.write({ diagramId: "shop", bytes, writtenAt: "2027-01-01T10:00:00.000Z" });
    new Uint8Array(bytes).fill(0);
    const firstRead = await recoveryDrafts.read("shop");
    new Uint8Array(firstRead!.bytes).fill(0);

    expect(textOf((await recoveryDrafts.read("shop"))?.bytes)).toBe("unsaved");
    expect(await recoveryDrafts.idsBeginningWith("sh")).toEqual(["shop"]);
    await recoveryDrafts.remove("shop");
    expect(await recoveryDrafts.read("shop")).toBeNull();
  });

  test("NV-10.3 a large draft stays in the page too, where a worker writes the browser's", async () => {
    vi.stubGlobal("document", { visibilityState: "visible" });
    try {
      const { recoveryDrafts } = createMemoryAppStorage();
      const writtenAt = "2027-01-01T10:00:00.000Z";
      const bytes = new ArrayBuffer(1_500_000);
      await recoveryDrafts.writeAndGiveAway({ diagramId: "large", bytes, writtenAt });
      expect((await recoveryDrafts.read("large"))?.bytes.byteLength).toBe(1_500_000);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("NV-10.3 keeps a file's link with what the file had", async () => {
    const { fileLinks } = createMemoryAppStorage();
    const link = {
      diagramId: "shop",
      fileHandle: { kind: "file", name: "shop.dbts.json" } as unknown as FileSystemFileHandle,
      folderHandle: null,
      fileName: "shop.dbts.json",
      stamp: { lastModified: 1000, size: 20 },
    };
    await fileLinks.write(link, bytesOf("first"));
    await fileLinks.keepBase("shop", { lastModified: 2000, size: 21 }, bytesOf("second"));

    const [kept] = await fileLinks.list();
    expect(kept).toEqual({ ...link, stamp: { lastModified: 2000, size: 21 } });
    expect(textOf(await fileLinks.readBase(kept!))).toBe("second");
    await fileLinks.remove("shop");
    expect(await fileLinks.read("shop")).toBeNull();
  });

  test("NV-10.3 asks no question of a first visit, and two pages share nothing", () => {
    const { rememberedValues } = createMemoryAppStorage();
    expect(new SavingPreferences(rememberedValues).shouldAskOnFirstVisit).toBe(false);
    rememberedValues?.setItem("layout", "changed");
    expect(rememberedValues?.getItem("layout")).toBe("changed");
    expect(createMemoryAppStorage().rememberedValues?.getItem("layout")).toBeNull();
  });
});

describe("the database in memory", () => {
  test("an aborted transaction leaves everything as it was", async () => {
    const database = createMemoryDatabase(upgradeBrowserDatabase);
    const write = (work: (store: IDBObjectStore) => void, isAborted = false) => {
      const transaction = database.transaction("diagramDocuments", "readwrite");
      const done = transactionDone(transaction);
      work(transaction.objectStore("diagramDocuments"));
      if (isAborted) {
        transaction.abort();
      }
      return done;
    };
    await write((store) => store.put("first", "shop"));

    const aborted = write((store) => {
      store.put("second", "shop");
      store.put("new", "blog");
      store.delete("shop");
    }, true);
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });

    const transaction = database.transaction("diagramDocuments");
    const stored = transaction.objectStore("diagramDocuments").getAll();
    await transactionDone(transaction);
    expect(stored.result).toEqual(["first"]);
    expect(() => transaction.abort()).toThrow("finished");
  });
});
