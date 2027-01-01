// The storage of the guided tour's page (NV-10.3): the classes that keep diagrams in this browser, over a
// database in the page's memory, so saving, versions and drafts work as they do elsewhere and nothing of
// them is there once the page is closed.
import { SavingPreferences } from "#lib/features/diagrams/saving-preferences.svelte.ts";
import { upgradeBrowserDatabase } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks } from "#lib/storage/file-links.ts";
import { FileStorage } from "#lib/storage/file-storage.ts";
import { loadBrowserVersions, loadOnce } from "#lib/storage/load-version-storage.ts";
import { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";
import type { RememberedValues } from "#lib/storage/remembered-values.ts";
import type { AppStorage } from "#lib/storage/storage-context.ts";
import { StoragePersistence } from "#lib/storage/storage-persistence.svelte.ts";

import { createMemoryDatabase } from "./memory-database.ts";

/** The draft worker opens the browser's own database, so it writes no draft here, however large. */
const noDraftWorker = {
  isReady: () => Promise.resolve(false),
  write: () => Promise.reject(new Error("Drafts in memory are written by the page.")),
};

export function createMemoryRememberedValues(): RememberedValues {
  const values = new Map<string, string>();
  return {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => void values.set(name, value),
    removeItem: (name) => void values.delete(name),
  };
}

export function createMemoryAppStorage(): AppStorage {
  const memoryDatabase = createMemoryDatabase(upgradeBrowserDatabase);
  const database = () => Promise.resolve(memoryDatabase);
  const rememberedValues = createMemoryRememberedValues();
  // Answers what a first visit is asked (PG-11.4): new diagrams are not made here.
  new SavingPreferences(rememberedValues).update({ newDiagramPlace: "browser" });
  return {
    diagrams: new BrowserStorage({ database }),
    recoveryDrafts: new RecoveryDrafts(database, noDraftWorker),
    fileLinks: new FileLinks(database),
    files: new FileStorage(),
    // There is nothing to ask the browser to keep.
    persistence: new StoragePersistence({ storageManager: null, memory: null }),
    versions: loadOnce(async () => {
      const { BrowserVersions } = await loadBrowserVersions();
      return new BrowserVersions({ database });
    }),
    rememberedValues,
  };
}
