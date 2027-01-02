// A live connection for tests: the test is the server, and says when a connection opens, what comes
// in and how it ends.
import type { LiveEditorMessage, LiveServerMessage } from "@dbtablesketch/core-protocol";

import type { LiveConnection, LiveConnectionListeners } from "./live-connection.ts";

/** What a browser tells of a connection that was lost or never opened. */
export const lostNetworkCode = 1006;

export class FakeLiveConnection implements LiveConnection {
  /** The diagram of every connection that was asked for, in order. */
  readonly openedDiagrams: string[] = [];
  /** Every message that was sent, over all connections. */
  readonly sentMessages: LiveEditorMessage[] = [];
  isBehind = false;
  #listeners: LiveConnectionListeners | null = null;
  #isOpen = false;

  /** Whether a connection is open or about to be. */
  get isInUse(): boolean {
    return this.#listeners !== null;
  }

  open(diagramId: string, listeners: LiveConnectionListeners): void {
    this.openedDiagrams.push(diagramId);
    this.#listeners = listeners;
    this.#isOpen = false;
  }

  send(message: LiveEditorMessage): number {
    if (this.#isOpen) {
      this.sentMessages.push(message);
    }
    return JSON.stringify(message).length;
  }

  close(): void {
    this.#listeners = null;
    this.#isOpen = false;
  }

  /** The server takes the connection. */
  accept(): void {
    this.#isOpen = true;
    this.#used().opened();
  }

  /** The server sends a message. */
  tell(message: LiveServerMessage): void {
    this.#used().received(message);
  }

  /** The connection ends, or cannot be opened. */
  end(code: number = lostNetworkCode, text = ""): void {
    const listeners = this.#used();
    this.close();
    listeners.closed(code, text);
  }

  #used(): LiveConnectionListeners {
    if (this.#listeners === null) {
      throw new Error("No connection was asked for");
    }
    return this.#listeners;
  }
}
