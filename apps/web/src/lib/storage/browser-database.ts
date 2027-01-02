// The IndexedDB database of static mode (PG-08): saved diagrams, recovery drafts, file links with
// what was last in the files, and tagged versions. One database per site, opened once per page. The store names and version
// are exported so end-to-end tests can put diagrams into storage the same way the app does.
import { StorageError, toStorageError } from "./storage-adapter.ts";
import { storageName } from "./storage-names.ts";

export const browserDatabaseName = storageName("dbtablesketch");
/**
 * The playground's database on a server (PG-01), beside the one above, where the server build keeps
 * the drafts and file links of the server's diagrams: neither finds what the other keeps.
 */
export const playgroundDatabaseName = storageName("dbtablesketch-playground");
/** Raise by one with an upgrade step in `upgradeBrowserDatabase` whenever the stores change. */
export const browserDatabaseVersion = 4;

export const storeNames = {
  /** DiagramSummary records, keyed by `id`. */
  diagramSummaries: "diagramSummaries",
  /** The bytes of each saved diagram (an ArrayBuffer), keyed by the diagram id. */
  diagramDocuments: "diagramDocuments",
  /** RecoveryDraft records, keyed by `diagramId`. */
  recoveryDrafts: "recoveryDrafts",
  /** FileLink records, keyed by `diagramId` (PG-09.5). */
  fileLinks: "fileLinks",
  /** LinkedFileBase records, keyed by the diagram id (PG-19.1). */
  linkedFileBases: "linkedFileBases",
  /** VersionSummary records with their `diagramId`, keyed by `id` (VH-01.4). */
  diagramVersions: "diagramVersions",
  /** The bytes of each tagged version (an ArrayBuffer), keyed by the version id. */
  versionDocuments: "versionDocuments",
} as const;

/** The index of `diagramVersions` that finds a diagram's versions. */
export const versionsByDiagramIndex = "diagramId";

export function upgradeBrowserDatabase(database: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    database.createObjectStore(storeNames.diagramSummaries, { keyPath: "id" });
    database.createObjectStore(storeNames.diagramDocuments);
    database.createObjectStore(storeNames.recoveryDrafts, { keyPath: "diagramId" });
  }
  if (oldVersion < 2) {
    database.createObjectStore(storeNames.fileLinks, { keyPath: "diagramId" });
  }
  if (oldVersion < 3) {
    database
      .createObjectStore(storeNames.diagramVersions, { keyPath: "id" })
      .createIndex(versionsByDiagramIndex, "diagramId");
    database.createObjectStore(storeNames.versionDocuments);
  }
  if (oldVersion < 4) {
    database.createObjectStore(storeNames.linkedFileBases);
  }
}

/** Resolves with a request's result once it succeeds. */
export function requestResult<Result>(request: IDBRequest<Result>): Promise<Result> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves once a transaction is written; rejects when it fails or is aborted. */
export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error ?? new DOMException("The transaction was aborted", "AbortError"));
  });
}

/** Undoes a transaction, or does nothing when it has already finished. */
export function abortQuietly(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // Already finished or aborted.
  }
}

/** A database of this site: its name, its version and what makes or upgrades its stores. */
export type DatabasePlan = {
  name: string;
  version: number;
  upgrade: (database: IDBDatabase, oldVersion: number) => void;
};

/**
 * Opens a database, creating or upgrading its stores. Fails with the `blocked` problem when the
 * browser gives this site no IndexedDB (or refuses to open it), and `full` when there is no room to
 * create it.
 */
export async function openPlannedDatabase(
  { name, version, upgrade }: DatabasePlan,
  databaseFactory: IDBFactory | undefined = globalThis.indexedDB,
): Promise<IDBDatabase> {
  if (!databaseFactory) {
    throw new StorageError("blocked", "This browser gives the page no IndexedDB storage.");
  }
  try {
    const request = databaseFactory.open(name, version);
    request.onupgradeneeded = (event) => {
      upgrade(request.result, event.oldVersion);
    };
    const database = await requestResult(request);
    // A newer app in another tab needs a newer version: let it upgrade instead of blocking it.
    database.onversionchange = () => database.close();
    return database;
  } catch (error) {
    const storageError = toStorageError(error, "The browser storage could not be opened.");
    if (storageError.problem === "full") {
      throw storageError;
    }
    throw new StorageError("blocked", storageError.message, { cause: error });
  }
}

/** Opens the database of the diagrams kept in this browser (`openPlannedDatabase`). */
export function openBrowserDatabase(
  databaseFactory?: IDBFactory,
  databaseName = browserDatabaseName,
): Promise<IDBDatabase> {
  return openPlannedDatabase(
    { name: databaseName, version: browserDatabaseVersion, upgrade: upgradeBrowserDatabase },
    databaseFactory,
  );
}

/**
 * Opens the database on first use and hands the same connection to every later caller; a failed
 * open is tried again on the next call (the user may allow storage in the meantime).
 */
export function sharedDatabaseConnection(
  openDatabase: () => Promise<IDBDatabase> = () => openBrowserDatabase(),
): () => Promise<IDBDatabase> {
  let connection: Promise<IDBDatabase> | null = null;
  return () => {
    if (!connection) {
      connection = openDatabase().catch((error: unknown) => {
        connection = null;
        throw error;
      });
    }
    return connection;
  };
}
