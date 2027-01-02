// The port of a diagram's live connection (09-core-interface.md, Live editing; decision D26): it
// carries messages between the main thread and the server and knows nothing of what they say. The
// adapter is web-socket-connection.ts, and tests use fake-live-connection.ts.
import type { LiveEditorMessage, LiveServerMessage } from "@dbtablesketch/core-protocol";

/** Why the server closed a connection. */
export const closeCodes = {
  serverStops: 1001,
  unreadableMessage: 1008,
  messageTooLarge: 1009,
  serverFailure: 1011,
  signedOut: 4401,
  diagramMissing: 4404,
  tooSlow: 4408,
} as const;

/** The text beside `diagramMissing` when the diagram was deleted. */
export const deletedCloseText = "deleted";

export type LiveConnectionListeners = {
  opened: () => void;
  received: (message: LiveServerMessage) => void;
  /**
   * The connection ended, or never opened, which a browser does not tell apart from a lost network.
   * Without a code of the server's it is one of the browser's (1006). `text` is what the server
   * says beside the code.
   */
  closed: (code: number, text: string) => void;
};

export interface LiveConnection {
  /** Opens a connection to the diagram in place of the one before, whose listeners hear no more. */
  open(diagramId: string, listeners: LiveConnectionListeners): void;
  /** Sends a message and tells its length in characters. Without an open connection it is dropped. */
  send(message: LiveEditorMessage): number;
  /** Whether the network has not taken all that was sent yet. */
  readonly isBehind: boolean;
  /** Ends the connection. Its listeners hear no more, `closed` included. */
  close(): void;
}
