// Saving a diagram of a server as it is changed (RT-07.1): one LiveSession for the diagram that is
// open, the revision it leaves for whoever saves or tags it, and what waits for its confirmations.
import type { EventPayload } from "@dbtablesketch/core-protocol";

import { liveMessages } from "#lib/i18n/live-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { ServerStorage } from "#lib/storage/server-storage.ts";

import { showConflictNotice, type Conflict } from "./conflict-notice.ts";
import { conflictsOf } from "./conflict-sentences.ts";
import { editorOpenObjects, type EditorStates } from "./editor-open-objects.ts";
import { LiveAccessFollower, type LiveAccessPorts } from "./live-access-follower.svelte.ts";
import type { LiveConnection } from "./live-connection.ts";
import type { LiveSavingEvents, LiveSavingPort } from "./live-saving-port.ts";
import {
  LiveSession,
  type LiveEndReason,
  type LiveReceived,
  type LiveSessionOptions,
} from "./live-session.svelte.ts";
import { RemovedObjects } from "./removed-objects.ts";
import { WebSocketConnection } from "./web-socket-connection.ts";

export type LiveSavingOptions = {
  session: Pick<CoreSession, "liveCore" | "whenEditsSettle" | "isReadOnly">;
  storage: Pick<
    ServerStorage,
    "load" | "revisionOf" | "levelOf" | "setLevel" | "readLevel" | "followLive" | "setLive"
  >;
  /** The version of the app in the browser. */
  appVersion: string;
  /** The open document became live, so an editor that shows its code reads it again. */
  onAdopted?: () => void;
  /** The editor's states, for the notice that somebody else deleted what is open (RT-01.8). */
  editor?: EditorStates;
  /** What the editor does when the person's level changes or their session ends (RT-04.3, RT-04.4). */
  access?: LiveAccessPorts;
  /** Replaced in tests. */
  showConflicts?: (conflicts: readonly Conflict[]) => void;
  connection?: LiveConnection;
  timer?: LiveSessionOptions["timer"];
};

export class LiveSaving implements LiveSavingPort {
  readonly #options: LiveSavingOptions;
  readonly #events: LiveSavingEvents;
  readonly #connection: LiveConnection;
  readonly #removedObjects: RemovedObjects | null;
  readonly #access: LiveAccessFollower | null;
  /** The live diagram; null before there is one, and after it was left. */
  #live = $state.raw<LiveSession | null>(null);
  #diagramId = "";
  /** Whether the diagram is saved whole, since there is no connection to be had. */
  #isGivenUp = false;
  /** Why the connection ended, as it was told last. */
  #toldEndReason: LiveEndReason | null = null;
  /** Whether changes waited since the server last had all of them. */
  #hadWaiting = false;
  /** Those who wait until the server has every change, or cannot have them. */
  #waiters: (() => void)[] = [];
  /** The revision under the document that the recovery draft was made of. */
  #draftRevision: number | null = null;

  constructor(options: LiveSavingOptions, events: LiveSavingEvents) {
    this.#options = options;
    this.#events = events;
    this.#connection = options.connection ?? new WebSocketConnection();
    this.#removedObjects = options.editor
      ? new RemovedObjects(editorOpenObjects(options.editor))
      : null;
    this.#access = options.access ? new LiveAccessFollower(options.access) : null;
  }

  /** The core changed the document; called before the editor's state follows the change. */
  noteChange(change: Pick<EventPayload<"changed">, "removed">): void {
    if (this.#live !== null) {
      this.#removedObjects?.note(change);
    }
  }

  /** The name of somebody whose change came in; null when nobody knows it. */
  nameOf(userId: string): string | null {
    return this.#live?.nameOf(userId) ?? null;
  }

  get isInUse(): boolean {
    return this.#live !== null && this.#live.state !== "unavailable";
  }

  get isSending(): boolean {
    const live = this.#live;
    return live !== null && !live.isHeld && (live.state === "live" || live.state === "connecting");
  }

  get isSignedOut(): boolean {
    return this.signedOut !== null;
  }

  /** Whether the person was signed out, or another account signed in since; null while neither. */
  get signedOut() {
    return this.#access?.signedOut ?? null;
  }

  async open(diagramId: string): Promise<void> {
    const live = this.#begin(diagramId);
    try {
      // A file of a newer version is only looked at.
      await live.start(() => !this.#options.session.isReadOnly);
    } catch (error) {
      if (this.#live === live) {
        this.leave();
      }
      throw error;
    }
    if (this.#live === live && this.#options.session.isReadOnly) {
      this.leave();
    }
  }

  adopt(diagramId: string): void {
    const { storage, onAdopted } = this.#options;
    const revision = storage.revisionOf(diagramId);
    const access = storage.levelOf(diagramId);
    if (this.#live !== null || revision === null || access === null) {
      return;
    }
    this.#begin(diagramId).startWithOpen({ revision, access });
    onAdopted?.();
  }

  async whenConfirmed(): Promise<boolean> {
    await this.#options.session.whenEditsSettle();
    while (this.isSending && this.#waitingCount > 0) {
      await new Promise<void>((resolve) => this.#waiters.push(resolve));
    }
    return this.isInUse && this.#waitingCount === 0;
  }

  noteDraft(): void {
    this.#draftRevision = this.#live?.revision ?? null;
  }

  followDraft(): void {
    if (this.#draftRevision !== null) {
      this.#options.storage.followLive(this.#diagramId, this.#draftRevision);
    }
  }

  leave(): void {
    const live = this.#live;
    if (live === null) {
      return;
    }
    this.#live = null;
    this.#access?.stop();
    this.#hadWaiting = false;
    live.close();
    this.#options.storage.setLive(this.#diagramId, false);
    this.#releaseWaiters();
  }

  get #waitingCount(): number {
    return this.#live?.waitingCount ?? 0;
  }

  /** A session for the diagram, in place of the one before. */
  #begin(diagramId: string): LiveSession {
    this.leave();
    const { session, storage, appVersion, timer } = this.#options;
    this.#diagramId = diagramId;
    this.#isGivenUp = false;
    this.#toldEndReason = null;
    this.#draftRevision = null;
    const live: LiveSession = new LiveSession({
      diagramId,
      core: session.liveCore(),
      connection: this.#connection,
      loadDiagram: async () => {
        const bytes = await storage.load(diagramId);
        return {
          revision: storage.revisionOf(diagramId) ?? 0,
          access: storage.levelOf(diagramId) ?? "view",
          open: () => this.#events.openBytes(bytes),
        };
      },
      readLevel: () => storage.readLevel(diagramId),
      appVersion,
      changeTooLargeText: liveMessages.changeTooLarge,
      onReceived: (received) => {
        if (this.#live === live) {
          this.#received(received);
        }
      },
      onAccess: (access) => {
        if (this.#live === live) {
          storage.setLevel(diagramId, access);
          this.#access?.levelTold(access);
        }
      },
      onChanged: () => {
        if (this.#live === live) {
          this.#changed(live);
        }
      },
      timer,
    });
    this.#live = live;
    storage.setLive(diagramId, true);
    return live;
  }

  #received(received: LiveReceived): void {
    const { message } = received;
    if (message.type === "batch") {
      const connectionId = this.#live?.connectionId ?? null;
      const isOwn = connectionId !== null && message.connection_id === connectionId;
      this.#removedObjects?.tell(message, isOwn);
      const { revision, updated_at: savedAt } = message;
      this.#options.storage.followLive(this.#diagramId, revision, savedAt);
      this.#events.stored(savedAt);
    }
    this.#tellConflicts(received);
    if (this.#waitingCount > 0) {
      return;
    }
    if (this.#hadWaiting) {
      this.#hadWaiting = false;
      this.#events.confirmed();
    }
    this.#releaseWaiters();
  }

  /** Tells what became of the changes that met somebody else's: one notice for a message. */
  #tellConflicts(received: LiveReceived): void {
    const live = this.#live;
    if (live === null) {
      return;
    }
    const conflicts = conflictsOf(received, {
      ownUserId: live.ownUserId,
      nameOf: (userId) => live.nameOf(userId),
    });
    if (conflicts.length > 0) {
      (this.#options.showConflicts ?? showConflictNotice)(conflicts);
    }
  }

  /** What waits, or what became of the connection, is something else than before. */
  #changed(live: LiveSession): void {
    this.#hadWaiting ||= live.waitingCount > 0;
    if (!this.isSending) {
      this.#releaseWaiters();
    }
    const endReason = live.state === "ended" ? live.endReason : null;
    if (endReason !== this.#toldEndReason) {
      this.#toldEndReason = endReason;
      if (endReason !== null) {
        this.#access?.ended(endReason, live);
      }
    }
    if (live.state === "unavailable" && !this.#isGivenUp) {
      // Once only: from here on the revision is the one of the last whole save.
      this.#isGivenUp = true;
      const { storage } = this.#options;
      storage.setLive(this.#diagramId, false);
      // The document has everything up to here, also when a later one was loaded and not opened.
      storage.followLive(this.#diagramId, live.revision);
      this.#events.unavailable();
    }
  }

  #releaseWaiters(): void {
    const waiters = this.#waiters;
    this.#waiters = [];
    for (const release of waiters) {
      release();
    }
  }
}
