// Who can look at the open diagram (SH-02), and what the person who opened it may do (TM-03.4): the
// visibility, the share id and the level as the server holds them. The visibility is changed at once
// and put back when the server refuses. The Share menu, the badges, Manage access and Diagram
// settings all show this one state. It is not part of the document, so changing it is no undo step
// and leaves no unsaved changes (SH-02.5).
import { allowedActionsOf } from "#lib/features/diagrams/access-level-rules.ts";
import { messages } from "#lib/i18n/en.ts";
import type { AccessLevel, DiagramVisibility, StoredAccess } from "#lib/storage/server-storage.ts";
import { toStorageError, type StorageError } from "#lib/storage/storage-adapter.ts";

import type { PeopleAccessPorts } from "./people-access.svelte.ts";

/** The requests for one diagram: the server's, or the design preview's pretend ones. */
export type DiagramAccessClient = {
  setVisibility: (visibility: DiagramVisibility) => Promise<StoredAccess>;
  makeNewLink: () => Promise<StoredAccess>;
  /** The requests for people and groups (TM-04), loaded when Manage access is first opened. */
  loadPeoplePorts?: () => Promise<PeopleAccessPorts>;
  /** The server said that the person may not manage access any more (TM-07.4). */
  onManagingEnded?: () => void;
};

export class DiagramAccess {
  readonly #client: DiagramAccessClient;
  /** What the server holds; null while the diagram is not on the server, which cannot be shared. */
  #stored = $state.raw<StoredAccess | null>(null);
  /** The choice that is on its way to the server. */
  #chosen = $state<DiagramVisibility | null>(null);

  /** What the person may do with the diagram (TM-03.4); null while it is not on the server. */
  level = $state<AccessLevel | null>(null);
  /** Whether the server said that the person has no part in the diagram any more (TM-03.5). */
  isEnded = $state(false);
  readonly allowed = $derived(allowedActionsOf(this.isEnded ? "view" : this.level));

  /** Whether Manage access is open; it is loaded the first time. */
  isDialogOpen = $state(false);
  hasOpenedDialog = $state(false);
  /** What opened Manage access, which gets the focus back. */
  dialogOpener: HTMLElement | null = null;

  /** The visibility to show; null for a diagram that cannot be shared. */
  readonly visibility = $derived(
    this.#stored === null ? null : (this.#chosen ?? this.#stored.visibility),
  );
  /** The share id while the diagram is public here and on the server, else null. */
  readonly shareId = $derived(
    this.visibility === "public" && this.#stored?.visibility === "public"
      ? this.#stored.shareId
      : null,
  );
  readonly isChanging = $derived(this.#chosen !== null);

  /** Null where people and groups are not shown. */
  readonly loadPeoplePorts: (() => Promise<PeopleAccessPorts>) | null;

  constructor(client: DiagramAccessClient) {
    this.#client = client;
    this.loadPeoplePorts = client.loadPeoplePorts ?? null;
  }

  /** Takes what the server said when the diagram was opened or first saved. */
  take(stored: StoredAccess | null): void {
    // The answer of a choice on its way is newer.
    if (this.#chosen === null) {
      this.#stored = stored;
    }
  }

  /** The person has no access any more: nothing is shared or managed from here. */
  end(): void {
    this.isEnded = true;
    this.isDialogOpen = false;
    this.#stored = null;
  }

  /**
   * The person may not manage access any more: Manage access closes, and the editor turns to the
   * level that is left. False when it was closed already, so it is said once.
   */
  endManaging(): boolean {
    if (!this.isDialogOpen) {
      return false;
    }
    this.isDialogOpen = false;
    this.#client.onManagingEnded?.();
    return true;
  }

  /**
   * Shows the choice at once and sends it. On failure the choice goes back and the error is
   * returned. A choice made while another is on its way is sent after it, and only the first call
   * returns the error, so it is said once.
   */
  async choose(visibility: DiagramVisibility): Promise<StorageError | null> {
    if (this.#stored === null) {
      return null;
    }
    const isSending = this.#chosen !== null;
    this.#chosen = visibility;
    if (isSending) {
      return null;
    }
    try {
      while (this.#chosen !== this.#stored.visibility) {
        this.#stored = await this.#client.setVisibility(this.#chosen);
      }
      return null;
    } catch (error) {
      return toStorageError(error, messages.serverStorage.unexpectedAnswer);
    } finally {
      this.#chosen = null;
    }
  }

  /** Replaces the link, which stops working (SH-02.4). Returns the error on failure. */
  async makeNewLink(): Promise<StorageError | null> {
    try {
      this.#stored = await this.#client.makeNewLink();
      return null;
    } catch (error) {
      const problem = toStorageError(error, messages.serverStorage.unexpectedAnswer);
      if (problem.serverCode === "diagram_private") {
        // Made private in another tab or browser.
        this.#stored = { visibility: "private", shareId: null };
      }
      return problem;
    }
  }

  openDialog(opener: HTMLElement | null): void {
    this.dialogOpener = opener;
    this.hasOpenedDialog = true;
    this.isDialogOpen = true;
  }
}
