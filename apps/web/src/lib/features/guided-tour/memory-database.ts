// The browser's database, in the page's memory: as much of IndexedDB as the app's storage classes call
// (browser-storage.ts, browser-versions.ts, file-links.ts, recovery-drafts.ts), so those classes work on
// it as they are, and what they write is gone with the page.

type StoredKey = string;

type MemoryStore = {
  /** The field that is the key; null for a store whose keys are given beside the values. */
  keyPath: string | null;
  values: Map<StoredKey, unknown>;
  /** The field that each index goes by. */
  indexes: Map<string, string>;
};

type MemoryRequest = { result: unknown; error: null; onsuccess: (() => void) | null };

class MemoryTransaction {
  oncomplete: (() => void) | null = null;
  onabort: (() => void) | null = null;
  readonly error = null;

  readonly #stores: ReadonlyMap<string, MemoryStore>;
  /** What puts back each value that was changed. */
  readonly #undoSteps: (() => void)[] = [];
  #finishTimer: ReturnType<typeof setTimeout> | undefined;
  #isFinished = false;

  constructor(stores: ReadonlyMap<string, MemoryStore>) {
    this.#stores = stores;
    this.#finishWhenIdle();
  }

  objectStore(storeName: string) {
    const store = this.#stores.get(storeName);
    if (!store) {
      throw new DOMException(`There is no store ${storeName}.`, "NotFoundError");
    }
    const { values, indexes, keyPath } = store;
    const put = (value: unknown, key?: StoredKey) => {
      const copy: unknown = structuredClone(value);
      const storedKey = keyPath === null ? key : fieldOf(copy, keyPath);
      if (typeof storedKey !== "string") {
        throw new DOMException("The value has no key.", "DataError");
      }
      return this.#answer(() => {
        this.#keepForUndo(values, storedKey);
        values.set(storedKey, copy);
        return storedKey;
      });
    };
    return {
      put,
      add: put,
      get: (key: StoredKey) => this.#answer(() => structuredClone(values.get(key))),
      getAll: () => this.#answer(() => structuredClone([...values.values()])),
      getAllKeys: () => this.#answer(() => [...values.keys()]),
      count: (key: StoredKey) => this.#answer(() => (values.has(key) ? 1 : 0)),
      delete: (key: StoredKey) =>
        this.#answer(() => {
          this.#keepForUndo(values, key);
          values.delete(key);
        }),
      index: (indexName: string) => {
        const field = indexes.get(indexName);
        if (field === undefined) {
          throw new DOMException(`There is no index ${indexName}.`, "NotFoundError");
        }
        const found = (wanted: StoredKey) =>
          [...values].filter(([, value]) => fieldOf(value, field) === wanted);
        return {
          getAll: (wanted: StoredKey) =>
            this.#answer(() => structuredClone(found(wanted).map(([, value]) => value))),
          getAllKeys: (wanted: StoredKey) =>
            this.#answer(() => found(wanted).map(([storedKey]) => storedKey)),
        };
      },
    };
  }

  /** Puts back what was changed; fails as the browser's does once the transaction has finished. */
  abort(): void {
    if (this.#isFinished) {
      throw new DOMException("The transaction has finished.", "InvalidStateError");
    }
    clearTimeout(this.#finishTimer);
    this.#isFinished = true;
    for (const undoStep of this.#undoSteps.reverse()) {
      undoStep();
    }
    this.onabort?.();
  }

  /** The work is done at once, and its caller hears of it once it has set what listens. */
  #answer(work: () => unknown): MemoryRequest {
    const request: MemoryRequest = { result: work(), error: null, onsuccess: null };
    queueMicrotask(() => request.onsuccess?.());
    this.#finishWhenIdle();
    return request;
  }

  #keepForUndo(values: Map<StoredKey, unknown>, key: StoredKey): void {
    const isThere = values.has(key);
    const earlierValue = values.get(key);
    this.#undoSteps.push(() => {
      if (isThere) {
        values.set(key, earlierValue);
      } else {
        values.delete(key);
      }
    });
  }

  /** What an answer leads to runs before the next timer, so until then another request can follow. */
  #finishWhenIdle(): void {
    clearTimeout(this.#finishTimer);
    this.#finishTimer = setTimeout(() => {
      this.#isFinished = true;
      this.oncomplete?.();
    });
  }
}

function fieldOf(value: unknown, field: string): unknown {
  return (value as Record<string, unknown>)[field];
}

/** An empty database with the stores that `upgrade` makes in a new one. */
export function createMemoryDatabase(
  upgrade: (database: IDBDatabase, oldVersion: number) => void,
): IDBDatabase {
  const stores = new Map<string, MemoryStore>();
  const memoryDatabase = {
    createObjectStore(storeName: string, { keyPath = null }: { keyPath?: string | null } = {}) {
      const store: MemoryStore = { keyPath, values: new Map(), indexes: new Map() };
      stores.set(storeName, store);
      return {
        createIndex: (indexName: string, field: string) => store.indexes.set(indexName, field),
      };
    },
    transaction: () => new MemoryTransaction(stores),
  };
  const database = memoryDatabase as unknown as IDBDatabase;
  upgrade(database, 0);
  return database;
}
