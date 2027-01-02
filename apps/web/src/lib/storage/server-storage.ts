// ServerStorage (SV-06.9): server mode keeps saved diagrams on the server, through
// `/api/diagrams` (decision D7 of the server-storage plan). Every diagram on the server has a
// revision; a save sends the revision this tab last opened or saved (`base_revision`), so a save
// over someone else's newer one answers 409 `revision_conflict` instead of replacing it. The
// storage port has no revision, so this adapter remembers the revision of each diagram it loaded
// or saved (decision D13); a diagram it never loaded or saved is created with `POST`.
import { messages } from "#lib/i18n/en.ts";

import { cutDocumentOut, fieldsBeforeDocument } from "#lib/server-api/document-in-answer.ts";

import { personalPlace, placeOfTeam, placeQuery, type AccountPlace } from "./account-place.ts";
import { documentBytes, renameDiagramDocument } from "./diagram-document.ts";
import {
  diagramPath,
  diagramsPath,
  ServerRequests,
  type ServerRequestOptions,
} from "./server-request.ts";
import { StorageError, type DiagramSummary, type StorageAdapter } from "./storage-adapter.ts";

/** One item of `GET /api/diagrams` (`DiagramListItemBody` in the server's `dto.rs`). */
type DiagramListItem = {
  id: string;
  name: string;
  dialect: DiagramSummary["dialect"];
  table_count: number;
  updated_at: string;
  revision?: unknown;
  description?: unknown;
  created_at?: unknown;
  thumbnail_revision?: unknown;
  is_favorite?: unknown;
  visibility?: unknown;
  access?: unknown;
  folder_id?: unknown;
  is_locked?: unknown;
};

/** Who can open a diagram besides its owner (SH-01.1): nobody, or anyone with its link. */
export type DiagramVisibility = "private" | "public";

/** A diagram's visibility as the server holds it, with the id in its link while it is public. */
export type StoredAccess = { visibility: DiagramVisibility; shareId: string | null };

/** What the signed-in person may do with a diagram (D24), each level including the ones before it. */
export type AccessLevel = "view" | "comment" | "edit" | "admin";

/** One diagram on the server dashboard (DM-01.1, DM-11.1): the list's fields for its card. */
export type DashboardDiagram = {
  id: string;
  name: string;
  description: string;
  dialect: DiagramSummary["dialect"];
  tableCount: number;
  /** When the diagram was last saved, as an ISO 8601 date and time. */
  editedAt: string;
  /** When the diagram was first saved on the server, as an ISO 8601 date and time. */
  createdAt: string;
  /** The revision of its thumbnail (SV-06.13), or null when it has none. */
  thumbnailRevision: number | null;
  /** Whether the signed-in user starred it (DM-10.1). */
  isFavorite: boolean;
  /** Whether anyone with its link can look at it (DM-09.3). */
  visibility: DiagramVisibility;
  /** What the person may do with it (TM-03.6). */
  access: AccessLevel;
  /** The folder of its place it is in (DM-02), or null for none; always null under Shared with me. */
  folderId: string | null;
  /** Set while it is locked, so its name and description cannot be changed (DM-12.8); else left out. */
  isLocked?: true;
  /**
   * The stored revision when the list was read; Edit refuses to save over a newer one (DM-08.2).
   * 0 when the server sent none, which no stored diagram has, so such a diagram is never edited.
   */
  revision: number;
};

/** `GET /api/diagrams/{id}`: the document as JSON inside the envelope (D9). */
type DiagramAnswer = {
  revision: number;
  updated_at: string;
  document: unknown;
  visibility?: unknown;
  share_id?: unknown;
  access?: unknown;
};

/** The answer of the two sharing requests (SH-01.1, SH-02.4). */
type AccessAnswer = { visibility?: unknown; share_id?: unknown };

const privateAccess: StoredAccess = { visibility: "private", shareId: null };

/**
 * `POST` (201) and `PUT` (200): the diagram's new revision. `PUT` also says who can look at it, which
 * another tab may have changed (SH-04.2).
 */
type SavedAnswer = { revision: number; updated_at: string } & AccessAnswer;

/** The storage whose new diagrams go into one place (`ServerStorage.creatingIn`). */
export type PlacedStorage = StorageAdapter & Pick<ServerStorage, "create" | "revisionOf">;

export class ServerStorage implements StorageAdapter {
  readonly #requests: ServerRequests;
  /** The revision of each diagram this tab last loaded or saved, sent as `base_revision`. */
  readonly #revisions = new Map<string, number>();
  /** Who can look at each of those diagrams, as the server last said. */
  readonly #access = new Map<string, StoredAccess>();
  /** What the person may do with each of those diagrams (TM-03.3), as the last load said. */
  readonly #levels = new Map<string, AccessLevel>();
  /** When each of those diagrams was last saved, as the server said. */
  readonly #savedTimes = new Map<string, string>();

  /** The diagrams that are live, whose changes the server puts in order (RT-07). */
  readonly #liveDiagrams = new Set<string>();

  constructor(options: ServerRequestOptions = {}) {
    this.#requests = new ServerRequests(options);
  }

  /** The revision this tab holds for the diagram, or null when it never loaded or saved it. */
  revisionOf(diagramId: string): number | null {
    return this.#revisions.get(diagramId) ?? null;
  }

  /** Whether the diagram's changes go to the server as they are made, so nothing is saved whole. */
  isLive(diagramId: string): boolean {
    return this.#liveDiagrams.has(diagramId);
  }

  setLive(diagramId: string, isLive: boolean): void {
    if (isLive) {
      this.#liveDiagrams.add(diagramId);
    } else {
      this.#liveDiagrams.delete(diagramId);
    }
  }

  /** The document in this tab is the one of `revision` now, by a change that came or was confirmed. */
  followLive(diagramId: string, revision: number, savedAt?: string): void {
    this.#revisions.set(diagramId, revision);
    if (savedAt !== undefined) {
      this.#savedTimes.set(diagramId, savedAt);
    }
  }

  /** Who can look at the diagram, or null when this tab never loaded or saved it. */
  accessOf(diagramId: string): StoredAccess | null {
    return this.#access.get(diagramId) ?? null;
  }

  /** What the person may do with the diagram, or null when this tab never loaded or saved it. */
  levelOf(diagramId: string): AccessLevel | null {
    return this.#levels.get(diagramId) ?? null;
  }

  /** The live connection said what the person may do now (RT-04.3). */
  setLevel(diagramId: string, level: AccessLevel): void {
    this.#levels.set(diagramId, level);
  }

  /**
   * Asks the server again what the person may do with the diagram, after it refused a save (TM-03.5),
   * and who can look at it.
   * The revision this tab holds stays, so a later save still finds somebody else's newer one. Fails
   * with the `not_found` problem when the person has no level any more.
   */
  async readLevel(diagramId: string): Promise<AccessLevel> {
    const accessBefore = this.#access.get(diagramId);
    const answer = await this.#requests.send<(AccessAnswer & { access?: unknown }) | null>(
      "GET",
      diagramPath(diagramId),
    );
    const storedAccess = storedAccessOf(answer ?? {});
    if (storedAccess !== null && this.#access.get(diagramId) === accessBefore) {
      // Not over the answer of a choice made in this tab meanwhile.
      this.#access.set(diagramId, storedAccess);
    }
    const level = accessLevelOf(answer?.access) ?? "view";
    this.#levels.set(diagramId, level);
    return level;
  }

  /** When the diagram was last saved, or null when this tab never loaded or saved it. */
  savedAtOf(diagramId: string): string | null {
    return this.#savedTimes.get(diagramId) ?? null;
  }

  /** Makes the diagram public or private (SH-01.1); its revision stays. */
  async setVisibility(diagramId: string, visibility: DiagramVisibility): Promise<StoredAccess> {
    const answer = await this.#requests.send<AccessAnswer>(
      "PUT",
      `${diagramPath(diagramId)}/visibility`,
      new Blob([JSON.stringify({ visibility })]),
    );
    return this.#rememberAccess(diagramId, answer);
  }

  /** Gives a public diagram a new link; the old one stops working (SH-02.4). */
  async makeNewLink(diagramId: string): Promise<StoredAccess> {
    const answer = await this.#requests.send<AccessAnswer>(
      "POST",
      `${diagramPath(diagramId)}/share-link`,
    );
    return this.#rememberAccess(diagramId, answer);
  }

  /** The diagrams of a place (DM-06.2); a team the person is not in is the `not_found` problem. */
  async list(place: AccountPlace = personalPlace): Promise<DiagramSummary[]> {
    const items = await this.#requests.send<unknown>("GET", `${diagramsPath}${placeQuery(place)}`);
    if (!Array.isArray(items)) {
      throw this.#requests.unexpectedAnswer();
    }
    // The server lists the newest first (decision D6).
    return items.map((item) => summaryOf(item as DiagramListItem));
  }

  /** A place's diagrams with every field the dashboard's cards show, in one request. */
  async listDashboard(place: AccountPlace = personalPlace): Promise<DashboardDiagram[]> {
    const items = await this.#requests.send<unknown>("GET", `${diagramsPath}${placeQuery(place)}`);
    if (!Array.isArray(items)) {
      throw this.#requests.unexpectedAnswer();
    }
    return items.map((item) => dashboardDiagramOf(item as DiagramListItem));
  }

  /** Stars or unstars a diagram for the signed-in user (DM-10.1); both are idempotent. */
  async setFavorite(diagramId: string, isFavorite: boolean): Promise<void> {
    await this.#requests.send<unknown>(isFavorite ? "PUT" : "DELETE", favoritePath(diagramId));
  }

  /**
   * Stores a WebP or PNG as the thumbnail of a saved revision (SV-06.13, DM-01.6). A newer thumbnail
   * already stored (409 `thumbnail_outdated`) is kept and resolves quietly; any other failure is a
   * `StorageError`.
   */
  async uploadThumbnail(diagramId: string, revision: number, image: Blob): Promise<void> {
    await this.#requests.send<unknown>("PUT", thumbnailAddress(diagramId, revision), image, {
      contentType: image.type,
      harmlessErrorCode: "thumbnail_outdated",
    });
  }

  /**
   * Stores a PNG as the image of a public diagram at a saved revision (SH-04.2). A newer image
   * already stored (409 `share_image_outdated`) is kept and resolves quietly; any other failure is
   * a `StorageError`.
   */
  async uploadShareImage(diagramId: string, revision: number, image: Blob): Promise<void> {
    await this.#requests.send<unknown>(
      "PUT",
      `${diagramPath(diagramId)}/share-image?revision=${revision}`,
      image,
      { contentType: "image/png", harmlessErrorCode: "share_image_outdated" },
    );
  }

  /**
   * The document as the server holds it now, with its revision, or null when the diagram is
   * private. Unlike `load` it changes nothing this tab knows, so its next save still finds a newer
   * revision of somebody else. The page does not read the document itself, which would hold it up
   * (PF-04.1).
   */
  async readPublicDocument(
    diagramId: string,
  ): Promise<{ revision: number; bytes: ArrayBuffer } | null> {
    const answerBytes = await this.#requests.readBytes(diagramPath(diagramId));
    const bytes = cutDocumentOut(answerBytes)?.bytes ?? null;
    const answer = (
      bytes === null ? parseJson(answerBytes) : fieldsBeforeDocument(answerBytes)
    ) as DiagramAnswer | null;
    if (!isSavedAnswer(answer) || answer.document === undefined) {
      throw this.#requests.unexpectedAnswer();
    }
    return storedAccessOf(answer)?.visibility === "public"
      ? { revision: answer.revision, bytes: bytes ?? documentBytes(answer.document) }
      : null;
  }

  async load(diagramId: string): Promise<ArrayBuffer> {
    const answer = await this.#requests.send<DiagramAnswer>("GET", diagramPath(diagramId));
    if (!isSavedAnswer(answer) || answer.document === undefined) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    this.#savedTimes.set(diagramId, answer.updated_at);
    this.#access.set(diagramId, storedAccessOf(answer) ?? privateAccess);
    // An answer that does not say it never opens more than it must.
    this.#levels.set(diagramId, accessLevelOf(answer.access) ?? "view");
    return documentBytes(answer.document);
  }

  /** The server reads the list fields from the document itself (D4), so the summary is not sent. */
  async save(diagramId: string, bytes: ArrayBuffer): Promise<void> {
    await this.#saveDocument(diagramId, bytes);
  }

  /**
   * Creates the diagram with `POST` even when this tab already holds its id (DM-07.4: a file
   * opened from the launchpad never replaces a diagram on the server); an id the server holds
   * answers the `exists` problem. It goes into the team, or to the person's own without one.
   */
  async create(diagramId: string, bytes: ArrayBuffer, teamId: string | null = null): Promise<void> {
    const answer = await this.#postDocument(bytes, teamId);
    if (!isSavedAnswer(answer)) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    this.#savedTimes.set(diagramId, answer.updated_at);
    this.#access.set(diagramId, privateAccess);
    this.#levels.set(diagramId, "admin");
  }

  /**
   * This storage for one new diagram's place (DM-06.3): what it creates goes into the team, or to
   * the person's own for null. The revisions stay shared, so the diagram can be saved again here.
   */
  creatingIn(teamId: string | null): PlacedStorage {
    return {
      list: () => this.list(placeOfTeam(teamId)),
      load: (diagramId) => this.load(diagramId),
      save: async (diagramId, bytes) => {
        await this.#saveDocument(diagramId, bytes, teamId);
      },
      create: (diagramId, bytes) => this.create(diagramId, bytes, teamId),
      rename: (diagramId, diagramName) => this.rename(diagramId, diagramName),
      remove: (diagramId) => this.remove(diagramId),
      revisionOf: (diagramId) => this.revisionOf(diagramId),
    };
  }

  /**
   * Loads the document, changes its name and saves it with the revision it loaded (decision D15).
   * Only the static diagram list renames through the port; the server's list comes with DM-01.
   */
  async rename(diagramId: string, diagramName: string): Promise<DiagramSummary> {
    // Loaded here alone, so the start page does not load the file format's validator (PF-03.1).
    const { describeDiagramFile } = await import("./diagram-summary.ts");
    const bytes = renameDiagramDocument(await this.load(diagramId), diagramName);
    const saved = await this.#saveDocument(diagramId, bytes);
    const { id, name, dialect, tableCount } = describeDiagramFile(bytes);
    return { id, name, dialect, tableCount, savedAt: saved.updated_at };
  }

  async remove(diagramId: string): Promise<void> {
    await this.#requests.send<unknown>("DELETE", diagramPath(diagramId));
    this.#forget(diagramId);
  }

  /** Ends the signed-in guest's own access (TM-06.4): 403 `forbidden` for anybody else. */
  async leave(diagramId: string): Promise<void> {
    await this.#requests.send<unknown>("DELETE", `${diagramPath(diagramId)}/access/me`);
    this.#forget(diagramId);
  }

  #forget(diagramId: string): void {
    this.#revisions.delete(diagramId);
    this.#access.delete(diagramId);
    this.#levels.delete(diagramId);
    this.#savedTimes.delete(diagramId);
  }

  /** `PUT` with the remembered revision, or `POST` for a diagram this tab never loaded or saved. */
  async #saveDocument(
    diagramId: string,
    bytes: ArrayBuffer,
    teamId: string | null = null,
  ): Promise<SavedAnswer> {
    const baseRevision = this.#revisions.get(diagramId);
    const accessBefore = this.#access.get(diagramId);
    const answer =
      baseRevision === undefined
        ? await this.#postDocument(bytes, teamId)
        : await this.#requests.send<SavedAnswer>(
            "PUT",
            `${diagramPath(diagramId)}?base_revision=${baseRevision}`,
            bytes,
          );
    if (!isSavedAnswer(answer)) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    this.#savedTimes.set(diagramId, answer.updated_at);
    if (baseRevision === undefined) {
      // A new diagram is private, and whoever made it manages it.
      this.#access.set(diagramId, privateAccess);
      this.#levels.set(diagramId, "admin");
    } else if (this.#access.get(diagramId) === accessBefore) {
      // Not over the answer of a choice made in this tab while the save was on its way.
      this.#access.set(diagramId, storedAccessOf(answer) ?? accessBefore ?? privateAccess);
    }
    return answer;
  }

  /** `POST`: a team the person is not in any more says so, since nothing is wrong with the diagram. */
  async #postDocument(bytes: ArrayBuffer, teamId: string | null): Promise<SavedAnswer> {
    const path = `${diagramsPath}${placeQuery(placeOfTeam(teamId))}`;
    try {
      return await this.#requests.send<SavedAnswer>("POST", path, bytes);
    } catch (error) {
      if (teamId !== null && error instanceof StorageError && error.problem === "not_found") {
        throw new Error(messages.accountPlaces.teamGone, { cause: error });
      }
      throw error;
    }
  }

  #rememberAccess(diagramId: string, answer: AccessAnswer): StoredAccess {
    const access = storedAccessOf(answer);
    if (access === null) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#access.set(diagramId, access);
    return access;
  }
}

/** The access in an answer, or null when it says none; a public diagram always has a share id. */
function storedAccessOf(answer: AccessAnswer): StoredAccess | null {
  if (answer.visibility === "public" && typeof answer.share_id === "string") {
    return { visibility: "public", shareId: answer.share_id };
  }
  return answer.visibility === "private" ? privateAccess : null;
}

/** The level in an answer, or null when it names none this app knows. */
function accessLevelOf(access: unknown): AccessLevel | null {
  return access === "view" || access === "comment" || access === "edit" || access === "admin"
    ? access
    : null;
}

function favoritePath(diagramId: string): string {
  return `${diagramPath(diagramId)}/favorite`;
}

/**
 * Where a dashboard card loads a diagram's thumbnail (SV-06.14), with its revision in the address,
 * so a newer thumbnail is a new address and the browser never shows an older one (DM-01.7).
 */
export function thumbnailAddress(diagramId: string, thumbnailRevision: number): string {
  return `${diagramPath(diagramId)}/thumbnail?revision=${thumbnailRevision}`;
}

/** The dashboard's fields; a field that is missing or of the wrong type reads as empty. */
function dashboardDiagramOf(item: DiagramListItem): DashboardDiagram {
  const { thumbnail_revision } = item;
  return {
    id: item.id,
    name: item.name,
    description: typeof item.description === "string" ? item.description : "",
    dialect: item.dialect,
    tableCount: item.table_count,
    editedAt: item.updated_at,
    createdAt: typeof item.created_at === "string" ? item.created_at : item.updated_at,
    thumbnailRevision:
      typeof thumbnail_revision === "number" && Number.isInteger(thumbnail_revision)
        ? thumbnail_revision
        : null,
    isFavorite: item.is_favorite === true,
    visibility: item.visibility === "public" ? "public" : "private",
    access: accessLevelOf(item.access) ?? "view",
    folderId: typeof item.folder_id === "string" ? item.folder_id : null,
    revision: typeof item.revision === "number" ? item.revision : 0,
    ...(item.is_locked === true ? { isLocked: true as const } : {}),
  };
}

function summaryOf(item: DiagramListItem): DiagramSummary {
  return {
    id: item.id,
    name: item.name,
    dialect: item.dialect,
    tableCount: item.table_count,
    savedAt: item.updated_at,
    ...(item.access === "view" || item.access === "comment" ? { isChangeAllowed: false } : {}),
    ...(item.is_locked === true ? { isLocked: true as const } : {}),
  };
}

/** Null for bytes that are not JSON. */
function parseJson(bytes: ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function isSavedAnswer(answer: unknown): answer is SavedAnswer {
  if (typeof answer !== "object" || answer === null) {
    return false;
  }
  const { revision, updated_at } = answer as { revision?: unknown; updated_at?: unknown };
  return typeof revision === "number" && typeof updated_at === "string";
}
