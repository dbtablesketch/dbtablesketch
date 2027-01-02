// The storage port (docs/plans/09-core-interface.md, Persistence; 10-architecture.md, Frontend
// patterns). The core produces and accepts the bytes of a `.dbts.json` file; an adapter keeps
// them. Static mode uses BrowserStorage (IndexedDB) and FileStorage (files on disk); server mode
// uses ServerStorage (server-storage.ts, SV-06.9). Tagged versions have a port of
// their own (version-storage.ts).

import type { Dialect } from "@dbtablesketch/core-protocol";

/** What the diagram list shows about a saved diagram, kept next to its bytes. */
export type DiagramSummary = {
  id: string;
  name: string;
  dialect: Dialect;
  tableCount: number;
  /** When the diagram was last saved, as an ISO 8601 date and time. */
  savedAt: string;
  /**
   * When the diagram list last gave it another name since, which leaves `savedAt` and so the list's order
   * as they were; a tab that has the diagram open sees the new name by it.
   */
  renamedAt?: string;
  /** Set while Download is the diagram's save place (D4); Save downloads this file again. */
  downloadFileName?: string | null;
  /** False for a diagram on the server that the person may only look at (TM-03.6); else left out. */
  isChangeAllowed?: false;
  /** Set while the diagram is locked, so it cannot be renamed (DM-12.8); else left out. */
  isLocked?: true;
};

export interface StorageAdapter {
  /** Every saved diagram, the most recently saved first. */
  list(): Promise<DiagramSummary[]>;
  /** The bytes of a saved diagram; fails with the `not_found` problem when there is none. */
  load(diagramId: string): Promise<ArrayBuffer>;
  /** Writes the bytes and summary of a diagram, replacing what was saved before. */
  save(diagramId: string, bytes: ArrayBuffer, summary: DiagramSummary): Promise<void>;
  /** Gives a saved diagram a new name, in its summary and in the document. */
  rename(diagramId: string, diagramName: string): Promise<DiagramSummary>;
  /** Deletes a saved diagram, its recovery draft, its file link and its versions. */
  remove(diagramId: string): Promise<void>;
  /**
   * When the diagram this adapter loaded was last saved. Given by the server's, whose `list` leaves
   * out the diagrams of teams and other people.
   */
  savedAtOf?(diagramId: string): string | null;
}

/**
 * Why storage failed:
 * - `full`: the browser has no room left for this site (the quota is used up)
 * - `blocked`: the browser does not let this site store anything (private windows in some
 *   browsers, storage turned off in the settings, or a sandboxed page)
 * - `not_found`: the diagram is not saved in this browser (or on the server, in server mode)
 * - `conflict`: server mode, the diagram was saved elsewhere since this tab opened or last saved
 *   it (409 `revision_conflict`); the error holds the server's revision
 * - `offline`: server mode, the request got no answer (the network or the server is down)
 * - `exists`: server mode, a new diagram's id is already on the server (409 `diagram_exists`)
 * - `locked`: the diagram is locked against changes (DM-12; on a server 409 `diagram_locked`)
 * - `failed`: anything else
 */
export type StorageProblem =
  "full" | "blocked" | "not_found" | "conflict" | "offline" | "exists" | "locked" | "failed";

export class StorageError extends Error {
  readonly problem: StorageProblem;
  /** The revision the server holds, for the `conflict` problem; null otherwise. */
  readonly storedRevision: number | null;
  /** The server's error code, such as `diagram_too_large`; null for the browser's own problems. */
  readonly serverCode: string | null;

  constructor(
    problem: StorageProblem,
    message: string,
    options?: { cause?: unknown; storedRevision?: number | null; serverCode?: string },
  ) {
    super(message, options);
    this.name = "StorageError";
    this.problem = problem;
    this.storedRevision = options?.storedRevision ?? null;
    this.serverCode = options?.serverCode ?? null;
  }
}

/**
 * Whether the server refused because the person's level on the diagram is too low (TM-03.2). A person
 * with no level at all gets `not_found` instead.
 */
export function isLevelTooLow(error: unknown): boolean {
  return error instanceof StorageError && error.serverCode === "forbidden";
}

const fullStorageErrorNames = new Set([
  "QuotaExceededError",
  // Older Firefox versions name the quota error this way.
  "NS_ERROR_DOM_QUOTA_REACHED",
]);

const blockedStorageErrorNames = new Set([
  "SecurityError",
  // Firefox private windows (before version 115) refuse IndexedDB with this error.
  "InvalidStateError",
]);

function errorName(error: unknown): string | undefined {
  if (error !== null && typeof error === "object" && "name" in error) {
    const { name } = error as { name: unknown };
    return typeof name === "string" ? name : undefined;
  }
  return undefined;
}

/** The storage problem an error from the browser's storage stands for. */
export function storageProblemOf(error: unknown): StorageProblem {
  if (error instanceof StorageError) {
    return error.problem;
  }
  const name = errorName(error);
  if (name !== undefined && fullStorageErrorNames.has(name)) {
    return "full";
  }
  if (name !== undefined && blockedStorageErrorNames.has(name)) {
    return "blocked";
  }
  return "failed";
}

/** Wraps any error from the browser's storage in a StorageError with its problem. */
export function toStorageError(error: unknown, fallbackMessage: string): StorageError {
  if (error instanceof StorageError) {
    return error;
  }
  const message = error instanceof Error && error.message ? error.message : fallbackMessage;
  return new StorageError(storageProblemOf(error), message, { cause: error });
}
