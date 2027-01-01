// Linked files (PG-09.5, D9 and D10 of the saving plan): the file a diagram is saved to, kept in
// browser storage so the link survives a reload, a closed tab and an app update. Only browsers with
// the File System Access API (Chrome, Edge) make links. Not part of the StorageAdapter port: server
// mode keeps links in the browser too.
import {
  abortQuietly,
  requestResult,
  sharedDatabaseConnection,
  storeNames,
  transactionDone,
} from "./browser-database.ts";
import { toStorageError } from "./storage-adapter.ts";

/** The file's last modified time and size when the app last read or wrote it (PG-09.7). */
export type FileStamp = { lastModified: number; size: number };

export type FileLink = {
  diagramId: string;
  /** The file's own handle: from the open picker or a drop, or got from the folder on save. */
  fileHandle: FileSystemFileHandle;
  /** The folder Save as > This device chose (D9); null for a file opened from the computer (D10). */
  folderHandle: FileSystemDirectoryHandle | null;
  /** The file name, also kept apart so the list shows it without touching the handle. */
  fileName: string;
  /** Null until the file was read or written once in this link. */
  stamp: FileStamp | null;
};

/**
 * What a linked file had when the app last read or wrote it (PG-19.1), which a merge starts from. It
 * is apart from the link, since the diagram list reads every link.
 */
type LinkedFileBase = { stamp: FileStamp; bytes: ArrayBuffer };

const linkStores = [storeNames.fileLinks, storeNames.linkedFileBases];

export class FileLinks {
  readonly #database: () => Promise<IDBDatabase>;

  /** `database` is the connection shared with BrowserStorage (sharedDatabaseConnection). */
  constructor(database: () => Promise<IDBDatabase> = sharedDatabaseConnection()) {
    this.#database = database;
  }

  /** The diagram's link, or null when it has none. */
  async read(diagramId: string): Promise<FileLink | null> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readonly");
      const link = await requestResult<FileLink | undefined>(
        transaction.objectStore(storeNames.fileLinks).get(diagramId),
      );
      return link ?? null;
    } catch (error) {
      throw toStorageError(error, "The file link could not be read.");
    }
  }

  /** Every link, for the diagram list's file names (PG-09.8). */
  async list(): Promise<FileLink[]> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.fileLinks, "readonly");
      return await requestResult<FileLink[]>(
        transaction.objectStore(storeNames.fileLinks).getAll(),
      );
    } catch (error) {
      throw toStorageError(error, "The file links could not be read.");
    }
  }

  /**
   * Writes the link, replacing the diagram's earlier one with its base. `baseBytes` are what the file
   * had at the link's stamp; null when nothing was read from it or written to it yet.
   */
  write(link: FileLink, baseBytes: ArrayBuffer | null = null): Promise<void> {
    return this.#writeWithBase(link.diagramId, baseBytes, () => link);
  }

  /**
   * Keeps a new stamp after the file was read or written, with the bytes that it has then (PG-19.1);
   * does nothing when there is no link.
   */
  keepBase(diagramId: string, stamp: FileStamp, bytes: ArrayBuffer): Promise<void> {
    return this.#writeWithBase(diagramId, bytes, (link) => link && { ...link, stamp });
  }

  /**
   * What the file had when this link's stamp was taken (PG-19.1). Null when nothing is kept: for a link
   * from before this was kept, without room for it, or after another tab met the file again.
   */
  async readBase(link: FileLink): Promise<ArrayBuffer | null> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(storeNames.linkedFileBases, "readonly");
      const base = await requestResult<LinkedFileBase | undefined>(
        transaction.objectStore(storeNames.linkedFileBases).get(link.diagramId),
      );
      return base && link.stamp && isSameStamp(base.stamp, link.stamp) ? base.bytes : null;
    } catch (error) {
      throw toStorageError(error, "What the file had last could not be read.");
    }
  }

  async remove(diagramId: string): Promise<void> {
    try {
      const database = await this.#database();
      const transaction = database.transaction(linkStores, "readwrite");
      const written = transactionDone(transaction);
      transaction.objectStore(storeNames.fileLinks).delete(diagramId);
      transaction.objectStore(storeNames.linkedFileBases).delete(diagramId);
      await written;
    } catch (error) {
      throw toStorageError(error, "The file link could not be removed.");
    }
  }

  /**
   * Writes the link and its base together, so that the base is never another stamp's. Without room
   * for both the link is written alone, and nobody is told: a changed file then asks as it did before.
   */
  async #writeWithBase(
    diagramId: string,
    baseBytes: ArrayBuffer | null,
    linkAfter: (link: FileLink | undefined) => FileLink | undefined,
  ): Promise<void> {
    try {
      try {
        await this.#writeOnce(diagramId, baseBytes, linkAfter);
      } catch (error) {
        if (baseBytes === null) {
          throw error;
        }
        await this.#writeOnce(diagramId, null, linkAfter);
      }
    } catch (error) {
      throw toStorageError(error, "The file link could not be written.");
    }
  }

  async #writeOnce(
    diagramId: string,
    baseBytes: ArrayBuffer | null,
    linkAfter: (link: FileLink | undefined) => FileLink | undefined,
  ): Promise<void> {
    const database = await this.#database();
    const transaction = database.transaction(linkStores, "readwrite");
    const written = transactionDone(transaction);
    // Keep the rejection handled while the link is read; it is awaited at the end.
    written.catch(() => undefined);
    try {
      const links = transaction.objectStore(storeNames.fileLinks);
      const bases = transaction.objectStore(storeNames.linkedFileBases);
      const link = linkAfter(await requestResult<FileLink | undefined>(links.get(diagramId)));
      if (link) {
        links.put(link);
        if (baseBytes !== null && link.stamp !== null) {
          const base: LinkedFileBase = { stamp: link.stamp, bytes: baseBytes };
          bases.put(base, diagramId);
        } else {
          bases.delete(diagramId);
        }
      }
      await written;
    } catch (error) {
      abortQuietly(transaction);
      throw error;
    }
  }
}

/** The stamp of a file as the browser reports it now. */
export function stampOf(file: { lastModified: number; size: number }): FileStamp {
  return { lastModified: file.lastModified, size: file.size };
}

/** Whether two stamps describe the same file contents as far as the browser can tell. */
export function isSameStamp(first: FileStamp, second: FileStamp): boolean {
  return first.lastModified === second.lastModified && first.size === second.size;
}
