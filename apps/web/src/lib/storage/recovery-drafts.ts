// Recovery drafts (PG-08.3; 11-ui-architecture.md, Saving and recovery): shortly after every
// change the editor writes the unsaved document to browser storage, apart from the saved
// version, so a crash or a closed tab never loses work. Saving or discarding removes the draft;
// opening a diagram that still has one offers to restore it. Server mode keeps its drafts in
// the browser too, so this is not part of the StorageAdapter port.
import type { LiveUnsentCode, LiveWaitingChange } from "@dbtablesketch/core-protocol";

import {
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { DraftWorkerClient } from "./draft-worker-client.ts";
import { putRecoveryDraft } from "./put-recovery-draft.ts";
import { toStorageError, type StorageError } from "./storage-adapter.ts";

/** What the draft of a live diagram has that the server did not confirm (RT-04.5, RT-04.8). */
export type KeptChanges = {
  /** Whose changes they are; null when the editor had not heard it from the server yet. */
  userId: string | null;
  /** The last revision of the server's that the document has. */
  revision: number;
  /** Oldest first, each as it goes to the server, under the id it has. */
  changes: LiveWaitingChange[];
  /** Typed code that is in none of them (RT-06.2); null without any. */
  unsentCode: LiveUnsentCode | null;
  /** Whether the next page sends them without asking, since only the page had to be loaded again. */
  isSentByItself: boolean;
};

/**
 * The saved diagram in browser storage that a tab started from (PG-19.1): what it opened or last
 * saved. A merge with what another tab saved since starts from it.
 */
export type BrowserCopyBase = {
  /** When that one was saved; null when none was saved yet. */
  savedAt: string | null;
  /** When the diagram list renamed it after that, as its summary has it. */
  renamedAt?: string;
  bytes: ArrayBuffer;
};

export type RecoveryDraft = {
  /** The diagram's id; for the changes of somebody signed in `keptDraftId` (kept-changes.ts). */
  diagramId: string;
  bytes: ArrayBuffer;
  /** When the draft was written, as an ISO 8601 date and time. */
  writtenAt: string;
  /** What the draft was made from, since another tab can save before it is restored; none on a server. */
  base?: BrowserCopyBase;
  /** Set when nothing was changed yet: a diagram never saved, kept over a reload of its page. */
  isUnchanged?: true;
  /** Only for a live diagram. */
  kept?: KeptChanges;
};

/** What a live diagram adds to its draft: under which id, and what the server did not confirm. */
export type KeptInDraft = Required<Pick<RecoveryDraft, "diagramId" | "kept">>;

/**
 * A draft of this many bytes is written by the draft worker: storing it here would hold the page up
 * for longer than a letter typed meanwhile may wait (CM-03.6).
 */
const largeDraftBytes = 1_000_000;

/** Whether the page can be seen; a hidden one may be closing, and holding it up hurts nobody. */
function isPageShown(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "visible";
}

export class RecoveryDrafts {
  readonly #database: () => Promise<IDBDatabase>;
  readonly #draftWorker: Pick<DraftWorkerClient, "isReady" | "write">;
  /** The worker's last write, over when it is stored or has failed; everything else waits for it. */
  #workerWrite: Promise<void> = Promise.resolve();

  /** `database` is the connection shared with BrowserStorage (sharedDatabaseConnection). */
  constructor(
    database: () => Promise<IDBDatabase> = sharedDatabaseConnection(),
    draftWorker: Pick<DraftWorkerClient, "isReady" | "write"> = new DraftWorkerClient(),
  ) {
    this.#database = database;
    this.#draftWorker = draftWorker;
  }

  /**
   * Writes a draft whose bytes nothing else needs: a large one's are moved to the draft worker, so
   * they are empty here afterwards. Those of its base stay.
   */
  async writeAndGiveAway(draft: RecoveryDraft): Promise<void> {
    const byteCount = draft.bytes.byteLength + (draft.base?.bytes.byteLength ?? 0);
    if (byteCount < largeDraftBytes || !isPageShown()) {
      return this.write(draft);
    }
    const earlierWrite = this.#workerWrite;
    const written = (async () => {
      await earlierWrite;
      if (await this.#draftWorker.isReady()) {
        const { name } = await this.#database();
        await this.#draftWorker.write(name, draft);
      } else {
        await putRecoveryDraft(await this.#database(), draft);
      }
    })();
    this.#workerWrite = written.catch(() => undefined);
    try {
      await written;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be written.");
    }
  }

  async write(draft: RecoveryDraft): Promise<void> {
    try {
      await this.#workerWrite;
      await putRecoveryDraft(await this.#database(), draft);
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be written.");
    }
  }

  async read(diagramId: string): Promise<RecoveryDraft | null> {
    try {
      await this.#workerWrite;
      const database = await this.#database();
      const transaction = database.transaction(storeNames.recoveryDrafts, "readonly");
      const draft = await requestResult<RecoveryDraft | undefined>(
        transaction.objectStore(storeNames.recoveryDrafts).get(diagramId),
      );
      return draft ?? null;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be read.");
    }
  }

  /** The ids of the drafts that begin with this. */
  async idsBeginningWith(start: string): Promise<string[]> {
    try {
      await this.#workerWrite;
      const database = await this.#database();
      const transaction = database.transaction(storeNames.recoveryDrafts, "readonly");
      const store = transaction.objectStore(storeNames.recoveryDrafts);
      const draftIds = (await requestResult(store.getAllKeys())) as string[];
      return draftIds.filter((draftId) => draftId.startsWith(start));
    } catch (error) {
      throw toStorageError(error, "The recovery drafts could not be read.");
    }
  }

  async remove(diagramId: string): Promise<void> {
    try {
      await this.#workerWrite;
      const database = await this.#database();
      const transaction = database.transaction(storeNames.recoveryDrafts, "readwrite");
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.recoveryDrafts).delete(diagramId);
      await written;
    } catch (error) {
      throw toStorageError(error, "The recovery draft could not be removed.");
    }
  }
}

type DraftWriterOptions = {
  /** The diagram the drafts belong to; it can change later through `diagramId`. */
  diagramId: string;
  drafts: Pick<RecoveryDrafts, "writeAndGiveAway">;
  /** The current document in bytes of its own, for example from the core's `serialize`. */
  readDocument: () => Promise<ArrayBuffer>;
  /** What the document was made from in browser storage; null when nothing is known of it. */
  readBase?: () => BrowserCopyBase | null;
  /** What a live diagram adds; null when the server has everything, so that no draft is needed. */
  readKept?: () => Promise<KeptInDraft | null | undefined>;
  /** How long after the last change the draft is written. */
  delayMilliseconds?: number;
  /** Told when a draft could not be written; the writer keeps trying after later changes. */
  onProblem?: (error: StorageError) => void;
  /** The current time as ISO 8601. */
  now?: () => string;
};

/** Writes a recovery draft a short time after the last of a burst of changes (debounced). */
export class DraftWriter {
  readonly #options: Required<Omit<DraftWriterOptions, "onProblem" | "readBase" | "readKept">> &
    Pick<DraftWriterOptions, "onProblem" | "readBase" | "readKept">;
  #timer: ReturnType<typeof setTimeout> | null = null;
  /** The diagram the next draft is written for. */
  diagramId: string;
  /** When this writer last wrote a draft (ISO 8601), or null when it has not yet. */
  lastWrittenAt: string | null = null;
  /** The id of that draft. */
  lastWrittenId: string | null = null;
  /** Why the last draft could not be written; null when it was. */
  lastProblem: StorageError | null = null;
  #writing: Promise<void> = Promise.resolve();

  constructor(options: DraftWriterOptions) {
    this.#options = {
      ...options,
      delayMilliseconds: options.delayMilliseconds ?? 1000,
      now: options.now ?? (() => new Date().toISOString()),
    };
    this.diagramId = options.diagramId;
  }

  /** Whether a change is waiting to be written. */
  get isPending(): boolean {
    return this.#timer !== null;
  }

  /** Call after every change to the document. */
  schedule(): void {
    this.cancel();
    this.#timer = setTimeout(() => {
      this.#timer = null;
      void this.#write();
    }, this.#options.delayMilliseconds);
  }

  /** Writes a waiting change now, for example when the page is being hidden. */
  async flush(): Promise<void> {
    if (this.#timer !== null) {
      this.cancel();
      await this.#write();
    }
    await this.#writing;
  }

  /** Drops a waiting change, for example after Save wrote the document itself. */
  cancel(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #write(): Promise<void> {
    const { drafts, readDocument, readBase, readKept, now, onProblem } = this.#options;
    const diagramId = this.diagramId;
    // One write at a time, in order, so an older draft never replaces a newer one.
    this.#writing = this.#writing.then(async () => {
      try {
        const kept = await readKept?.();
        if (kept !== null) {
          // Asked first: a save meanwhile has more than these bytes, and would be a base too new.
          const base = readBase?.() ?? null;
          const bytes = await readDocument();
          const writtenAt = now();
          const draft = { diagramId, bytes, writtenAt, ...(base && { base }), ...kept };
          await drafts.writeAndGiveAway(draft);
          this.lastWrittenAt = writtenAt;
          this.lastWrittenId = draft.diagramId;
        }
        this.lastProblem = null;
      } catch (error) {
        this.lastProblem = toStorageError(error, "The recovery draft could not be written.");
        onProblem?.(this.lastProblem);
      }
    });
    return this.#writing;
  }
}
