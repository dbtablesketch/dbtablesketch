// What the storage controller asks of live editing (RT-07.1): while a diagram is live, its changes
// go over the connection as they are made, and nothing saves the whole diagram. The adapter is
// live-saving.svelte.ts, which is loaded with the first diagram of a server.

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
  /** Loads and opens a diagram and makes it live. Fails with a StorageError when it is not there. */
  open(diagramId: string): Promise<void>;
  /**
   * Makes the open document live, which was just saved whole and has not changed since. The core is
   * asked before this returns. Does nothing while a diagram is live or cannot be.
   */
  adopt(diagramId: string): void;
  /** Resolves once the server has every change so far; false when it cannot have them now. */
  whenConfirmed(): Promise<boolean>;
  /** The open document is about to be written to the recovery draft. */
  noteDraft(): void;
  /** The recovery draft was opened: a save of it replaces what the server had when it was written. */
  followDraft(): void;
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
  /** There is no connection to be had, so the whole diagram is saved from now on (RT-07.7). */
  unavailable: () => void;
};
