// Linked files (PG-09.5): the store, and the upgrade from database version 1.
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, test } from "vitest";

import {
  openBrowserDatabase,
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { BrowserStorage } from "./browser-storage.ts";
import { FileLinks, isSameStamp, type FileLink } from "./file-links.ts";
import { RecoveryDrafts } from "./recovery-drafts.ts";

const fileHandle = { kind: "file", name: "orders.dbts.json" } as unknown as FileSystemFileHandle;
const folderHandle = {
  kind: "directory",
  name: "Projects",
} as unknown as FileSystemDirectoryHandle;

function linkFor(diagramId: string, overrides: Partial<FileLink> = {}): FileLink {
  return {
    diagramId,
    fileHandle,
    folderHandle,
    fileName: "orders.dbts.json",
    stamp: null,
    ...overrides,
  };
}

function openLinks(databaseFactory: IDBFactory): FileLinks {
  return new FileLinks(sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)));
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function textOf(bytes: ArrayBuffer | null): string | null {
  return bytes && new TextDecoder().decode(bytes);
}

/** The database as a browser has it whose storage is full: nothing large can be written. */
function withoutRoomForBases(database: IDBDatabase): IDBDatabase {
  return {
    transaction: (...transactionArguments: Parameters<IDBDatabase["transaction"]>) => {
      const transaction = database.transaction(...transactionArguments);
      const objectStore = transaction.objectStore.bind(transaction);
      transaction.objectStore = (storeName) => {
        const store = objectStore(storeName);
        if (storeName === storeNames.linkedFileBases) {
          store.put = () => {
            throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
          };
        }
        return store;
      };
      return transaction;
    },
  } as unknown as IDBDatabase;
}

describe("FileLinks", () => {
  test("PG-09.5 a link is read back after the page is opened again, until it is removed", async () => {
    const databaseFactory = new IDBFactory();
    await openLinks(databaseFactory).write(
      linkFor("orders", { stamp: { lastModified: 1000, size: 20 } }),
    );

    const link = await openLinks(databaseFactory).read("orders");
    expect(link?.fileName).toBe("orders.dbts.json");
    expect(link?.fileHandle).toEqual(fileHandle);
    expect(link?.folderHandle).toEqual(folderHandle);
    expect(link?.stamp).toEqual({ lastModified: 1000, size: 20 });
    expect(await openLinks(databaseFactory).read("other")).toBeNull();

    await openLinks(databaseFactory).remove("orders");
    expect(await openLinks(databaseFactory).read("orders")).toBeNull();
  });

  test("PG-09.5 a file opened from the computer is linked without a folder", async () => {
    const databaseFactory = new IDBFactory();
    await openLinks(databaseFactory).write(linkFor("orders", { folderHandle: null }));

    const link = await openLinks(databaseFactory).read("orders");
    expect(link?.folderHandle).toBeNull();
    expect(link?.fileHandle).toEqual(fileHandle);
  });

  test("PG-09.7 keepBase keeps the file's last stamp and ignores a diagram with no link", async () => {
    const links = openLinks(new IDBFactory());
    await links.write(linkFor("orders"));

    await links.keepBase("orders", { lastModified: 2000, size: 30 }, bytesOf("orders"));
    await links.keepBase("missing", { lastModified: 2000, size: 30 }, bytesOf("missing"));

    expect((await links.read("orders"))?.stamp).toEqual({ lastModified: 2000, size: 30 });
    expect(await links.read("missing")).toBeNull();
    const missing = linkFor("missing", { stamp: { lastModified: 2000, size: 30 } });
    expect(await links.readBase(missing)).toBeNull();
  });

  test("PG-19.1 what the file had last is read back after the page is opened again", async () => {
    const databaseFactory = new IDBFactory();
    const opened = linkFor("orders", { stamp: { lastModified: 1000, size: 6 } });
    await openLinks(databaseFactory).write(opened, bytesOf("opened"));
    expect(textOf(await openLinks(databaseFactory).readBase(opened))).toBe("opened");

    const savedStamp = { lastModified: 2000, size: 5 };
    await openLinks(databaseFactory).keepBase("orders", savedStamp, bytesOf("saved"));
    const links = openLinks(databaseFactory);
    const saved = await links.read("orders");
    expect(saved?.stamp).toEqual(savedStamp);
    expect(textOf(await links.readBase(saved!))).toBe("saved");
    // A tab that still has the older stamp gets nothing: this is not what it read.
    expect(await links.readBase(opened)).toBeNull();
    // The list reads links alone.
    expect(await links.list()).toEqual([saved]);

    await links.remove("orders");
    expect(await links.readBase(saved!)).toBeNull();
  });

  test("PG-19.1 another file's link does not keep what the one before had", async () => {
    const links = openLinks(new IDBFactory());
    const stamp = { lastModified: 1000, size: 6 };
    await links.write(linkFor("orders", { stamp }), bytesOf("opened"));
    const moved = linkFor("orders", { fileName: "shop.dbts.json" });
    await links.write(moved);
    expect(await links.readBase(moved)).toBeNull();
    expect(await links.readBase({ ...moved, stamp })).toBeNull();
  });

  test("PG-19.1 without room for the bytes the stamp is kept alone", async () => {
    const database = await openBrowserDatabase(new IDBFactory());
    const links = new FileLinks(async () => withoutRoomForBases(database));
    await new FileLinks(async () => database).write(
      linkFor("orders", { stamp: { lastModified: 1000, size: 6 } }),
      bytesOf("opened"),
    );

    const stamp = { lastModified: 2000, size: 5 };
    await links.keepBase("orders", stamp, bytesOf("saved"));
    const link = await links.read("orders");
    expect(link?.stamp).toEqual(stamp);
    expect(await links.readBase(link!)).toBeNull();
    const transaction = database.transaction(storeNames.linkedFileBases);
    expect(await requestResult(transaction.objectStore(storeNames.linkedFileBases).count())).toBe(
      0,
    );
  });

  test("list returns every link", async () => {
    const links = openLinks(new IDBFactory());
    await links.write(linkFor("orders"));
    await links.write(linkFor("blog", { fileName: "blog.dbts.json" }));

    const diagramIds = (await links.list()).map((link) => link.diagramId).sort();
    expect(diagramIds).toEqual(["blog", "orders"]);
  });

  test("isSameStamp compares the last modified time and the size", () => {
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 1, size: 2 })).toBe(true);
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 3, size: 2 })).toBe(false);
    expect(isSameStamp({ lastModified: 1, size: 2 }, { lastModified: 1, size: 4 })).toBe(false);
  });
});

describe("browser database upgrade", () => {
  test("PG-09.5 opening a version 1 database upgrades it and keeps every saved diagram and draft", async () => {
    const databaseFactory = new IDBFactory();
    const summary = {
      id: "blog",
      name: "Blog",
      dialect: "postgresql",
      tableCount: 3,
      savedAt: "2026-11-30T10:00:00.000Z",
    };
    const documentBytes = new TextEncoder().encode("document").buffer as ArrayBuffer;
    const draftBytes = new TextEncoder().encode("draft").buffer as ArrayBuffer;

    const versionOne = databaseFactory.open("dbtablesketch", 1);
    versionOne.onupgradeneeded = () => {
      const database = versionOne.result;
      database.createObjectStore("diagramSummaries", { keyPath: "id" });
      database.createObjectStore("diagramDocuments");
      database.createObjectStore("recoveryDrafts", { keyPath: "diagramId" });
    };
    const oldDatabase = await new Promise<IDBDatabase>((resolve, reject) => {
      versionOne.onsuccess = () => resolve(versionOne.result);
      versionOne.onerror = () => reject(versionOne.error);
    });
    const transaction = oldDatabase.transaction(
      ["diagramSummaries", "diagramDocuments", "recoveryDrafts"],
      "readwrite",
    );
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    transaction.objectStore("diagramSummaries").put(summary);
    transaction.objectStore("diagramDocuments").put(documentBytes, "blog");
    transaction
      .objectStore("recoveryDrafts")
      .put({ diagramId: "blog", bytes: draftBytes, writtenAt: "2026-11-30T10:05:00.000Z" });
    await finished;
    oldDatabase.close();

    const database = await openBrowserDatabase(databaseFactory);
    expect(database.version).toBe(4);
    expect(database.objectStoreNames.contains("fileLinks")).toBe(true);

    const connection = sharedDatabaseConnection(() => Promise.resolve(database));
    const diagrams = new BrowserStorage({ database: connection });
    expect(await diagrams.list()).toEqual([summary]);
    expect(new TextDecoder().decode(await diagrams.load("blog"))).toBe("document");
    const draft = await new RecoveryDrafts(connection).read("blog");
    expect(draft && new TextDecoder().decode(draft.bytes)).toBe("draft");
  });

  test("PG-19.1 a version 3 database keeps its links, which have no base until the next save", async () => {
    const databaseFactory = new IDBFactory();
    const request = databaseFactory.open("dbtablesketch", 3);
    request.onupgradeneeded = () => {
      const { result: database } = request;
      database.createObjectStore("diagramSummaries", { keyPath: "id" });
      database.createObjectStore("diagramDocuments");
      database.createObjectStore("recoveryDrafts", { keyPath: "diagramId" });
      database.createObjectStore("fileLinks", { keyPath: "diagramId" });
      database
        .createObjectStore("diagramVersions", { keyPath: "id" })
        .createIndex("diagramId", "diagramId");
      database.createObjectStore("versionDocuments");
    };
    const versionThree = await requestResult(request);
    const link = linkFor("orders", { stamp: { lastModified: 1000, size: 6 } });
    const transaction = versionThree.transaction(["fileLinks", "diagramDocuments"], "readwrite");
    const written = transactionDone(transaction);
    transaction.objectStore("fileLinks").put(link);
    transaction.objectStore("diagramDocuments").put(bytesOf("document"), "orders");
    await written;
    versionThree.close();

    const links = openLinks(databaseFactory);
    expect(await links.read("orders")).toEqual(link);
    expect(await links.readBase(link)).toBeNull();
    const stamp = { lastModified: 2000, size: 5 };
    await links.keepBase("orders", stamp, bytesOf("saved"));
    expect(textOf(await links.readBase({ ...link, stamp }))).toBe("saved");
    const diagrams = new BrowserStorage({
      database: sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory)),
    });
    expect(textOf(await diagrams.load("orders"))).toBe("document");
  });
});
