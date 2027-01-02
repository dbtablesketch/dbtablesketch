// The live connection over a WebSocket, `GET /api/diagrams/{diagram_id}/live`.
import type { LiveEditorMessage, LiveServerMessage } from "@dbtablesketch/core-protocol";

import { diagramPath } from "#lib/storage/server-request.ts";

import {
  closeCodes,
  type LiveConnection,
  type LiveConnectionListeners,
} from "./live-connection.ts";

export type WebSocketConnectionOptions = {
  /** Replaced in tests; the browser's `WebSocket` otherwise. */
  makeSocket?: (address: string) => WebSocket;
  /** The address of the page, whose server has the diagram. */
  pageAddress?: string;
  /** Reads a message, null for what is none; all of it when not given. */
  readMessage?: (text: unknown) => LiveServerMessage | null;
};

export class WebSocketConnection implements LiveConnection {
  readonly #makeSocket: (address: string) => WebSocket;
  readonly #pageAddress: string;
  readonly #readMessage: (text: unknown) => LiveServerMessage | null;
  /** The socket whose events count; null when there is none. */
  #socket: WebSocket | null = null;

  constructor(options: WebSocketConnectionOptions = {}) {
    this.#makeSocket = options.makeSocket ?? ((address) => new WebSocket(address));
    this.#pageAddress = options.pageAddress ?? globalThis.location.href;
    this.#readMessage = options.readMessage ?? readMessage;
  }

  open(diagramId: string, listeners: LiveConnectionListeners): void {
    this.close();
    const socket = this.#makeSocket(liveAddress(this.#pageAddress, diagramId));
    this.#socket = socket;
    socket.addEventListener("open", () => {
      if (this.#socket === socket) {
        listeners.opened();
      }
    });
    socket.addEventListener("message", (event) => {
      if (this.#socket !== socket) {
        return;
      }
      const message = this.#readMessage(event.data);
      if (message === null) {
        this.close();
        listeners.closed(closeCodes.unreadableMessage, "");
        return;
      }
      listeners.received(message);
    });
    socket.addEventListener("close", (event) => {
      if (this.#socket === socket) {
        this.#socket = null;
        listeners.closed(event.code, event.reason);
      }
    });
  }

  send(message: LiveEditorMessage): number {
    const text = JSON.stringify(message);
    if (this.#socket?.readyState === WebSocket.OPEN) {
      this.#socket.send(text);
    }
    return text.length;
  }

  get isBehind(): boolean {
    return (this.#socket?.bufferedAmount ?? 0) > 0;
  }

  close(): void {
    const socket = this.#socket;
    this.#socket = null;
    socket?.close();
  }
}

/** The address of a diagram's connection on the server of the page. */
export function liveAddress(pageAddress: string, diagramId: string): string {
  const address = new URL(`${diagramPath(diagramId)}/live`, pageAddress);
  address.protocol = address.protocol === "https:" ? "wss:" : "ws:";
  return address.href;
}

/** The message, or null for what is none. Which types there are is for its reader to know. */
export function readMessage(text: unknown): LiveServerMessage | null {
  if (typeof text !== "string") {
    return null;
  }
  try {
    const message = JSON.parse(text) as { type?: unknown } | null;
    return typeof message?.type === "string" ? (message as LiveServerMessage) : null;
  } catch {
    return null;
  }
}
