// What the storage controller asks of live editing (RT-07.1): while a diagram is live, its changes
// go over the connection as they are made, and nothing saves the whole diagram. The adapter is
// live-saving.svelte.ts, which is loaded with the first diagram of a server.

import type { KeptChanges, KeptInDraft, RecoveryDraft } from "#lib/storage/recovery-drafts.ts";

export interface LiveSavingPort {
  /**
   * Whether the changes go over the connection. False before a diagram is live, and once there is no
   * connection to be had (RT-07.7): the whole diagram is saved then.
   */
  readonly isInUse: boolean;
  /** Whether what waits is on its way: false without a network, and when the person has to act. */
  readonly isSending: boolean;
  /** Whether the person was signed out, which a banner says (RT-04.4). */
  readonly isSignedOut: boolean;
  /** Whether the network is lost, so that it is tried again by itself (RT-04.5). */
  readonly isOffline: boolean;
  /** Whether the server has another version of the app, which a banner says (RT-04.8). */
  readonly isAppUpdated: boolean;
  /** How many of the person's changes the server has not confirmed. */
  readonly waitingCount: number;
  /** Whether typed code stays here, since it has errors or the server refused it (RT-06.2). */
  readonly hasUnsentCode: boolean;
  /** Whether changes of an earlier page are to be sent and have no answer. */
  readonly isSendingKept: boolean;
  /**
   * Loads and opens a diagram and makes it live. Fails with a StorageError when it is not there. The
   * changes of an earlier page are looked for in the browser, unless they are given here; null leaves
   * them out.
   */
  open(diagramId: string, keptDraft?: RecoveryDraft | null): Promise<void>;
  /**
   * Makes the open document live, which was just saved whole and has not changed since. The core is
   * asked before this returns. Does nothing while a diagram is live or cannot be.
   */
  adopt(diagramId: string): void;
  /** Resolves once the server has every change so far; false when it cannot have them now. */
  whenConfirmed(): Promise<boolean>;
  /**
   * What the recovery draft has to say of the open document; null when the server has everything, and
   * undefined when the diagram is not live.
   */
  readKept(): Promise<KeptInDraft | null | undefined>;
  /** Sends the changes of an earlier page. False when they cannot go over the connection. */
  sendKept(): boolean;
  /** Forgets the changes of an earlier page. */
  dropKept(): void;
  /** A recovery draft was opened: a save of it replaces what the server had when it was written. */
  followDraft(kept: KeptChanges): void;
  /** Another document takes the place of the live one, or the editor closes. */
  leave(): void;
}

/** What live editing tells the storage controller. */
export type LiveSavingEvents = {
  /** Opens a loaded diagram, in place of the one there. The core is asked before this returns. */
  openBytes: (bytes: ArrayBuffer) => Promise<void>;
  /** The server stored a change, of anybody's. */
  stored: (savedAt: string) => void;
  /** The server has every change of the person's. */
  confirmed: () => void;
  /** The thumbnail and the share image are old, and it is this editor that sends new ones (RT-07.8). */
  picturesDue: () => void;
  /** An earlier page left changes that the server does not have, which the person is asked about. */
  keptFound: (draft: RecoveryDraft) => void;
  /** The server answered every change of an earlier page, so their draft is not needed. */
  keptSettled: (draftId: string) => void;
  /** The diagram has to be loaded again, which would drop the changes that wait (RT-04.6). */
  changedWhileAway: () => void;
  /** The page has to be loaded again, and the next one sends what waits (RT-04.8). */
  appUpdated: () => void;
  /** There is no connection to be had, so the whole diagram is saved from now on (RT-07.7). */
  unavailable: () => void;
};
