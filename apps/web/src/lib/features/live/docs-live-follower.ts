// The docs of a signed-in person follow the live connection (RT-04.2): each change that comes in makes
// the page read the diagram again, as it does every 30 seconds without one (DC-01.4). So no core has
// to keep the document here, and a page without a connection is late and never wrong. The person's
// level does not matter, since nothing is sent.
import type { LiveServerMessage } from "@dbtablesketch/core-protocol";

import { appVersion } from "#lib/app-info.ts";
import type { SharedDiagram } from "#lib/features/sharing/shared-diagram.svelte.ts";

import { closeCodes, type LiveConnection } from "./live-connection.ts";
import { ReconnectTimer, type ReconnectTimerOptions } from "./reconnect-timer.ts";
import { readMessage, WebSocketConnection } from "./web-socket-connection.ts";

/** Changes that come faster than this are read together. */
export const readAtMostEveryMilliseconds = 1_000;

type FollowedPage = Pick<SharedDiagram, "entityTag" | "checkNow">;

export type DocsLiveFollowerOptions = {
  connection?: LiveConnection;
  timer?: Omit<ReconnectTimerOptions, "connect">;
};

/** After these a new connection would end the same way. */
const finalCodes: ReadonlySet<number> = new Set([
  closeCodes.unreadableMessage,
  closeCodes.signedOut,
  closeCodes.diagramMissing,
]);

export class DocsLiveFollower {
  readonly #diagramId: string;
  readonly #page: FollowedPage;
  readonly #connection: LiveConnection;
  readonly #reconnecting: ReconnectTimer;
  readonly #setTimer: NonNullable<ReconnectTimerOptions["setTimer"]>;
  readonly #clearTimer: NonNullable<ReconnectTimerOptions["clearTimer"]>;
  /** Runs until the page may read again; null when it may now. */
  #pause: ReturnType<typeof setTimeout> | null = null;
  /** Whether something came in during the pause. */
  #isReadWanted = false;

  constructor(diagramId: string, page: FollowedPage, options: DocsLiveFollowerOptions = {}) {
    this.#diagramId = diagramId;
    this.#page = page;
    this.#connection =
      options.connection ?? new WebSocketConnection({ readMessage: readMessageType });
    this.#setTimer = options.timer?.setTimer ?? ((run, delay) => setTimeout(run, delay));
    this.#clearTimer = options.timer?.clearTimer ?? ((timer) => clearTimeout(timer));
    this.#reconnecting = new ReconnectTimer({ ...options.timer, connect: () => this.#connect() });
  }

  /** Call once the page shows the diagram. */
  start(): void {
    this.#connect();
  }

  stop(): void {
    this.#connection.close();
    this.#reconnecting.stop();
    if (this.#pause !== null) {
      this.#clearTimer(this.#pause);
      this.#pause = null;
    }
  }

  #connect(): void {
    this.#connection.open(this.#diagramId, {
      opened: () => {
        this.#connection.send({
          type: "join",
          revision: revisionOf(this.#page.entityTag),
          app_version: appVersion,
        });
      },
      received: (message) => this.#receive(message),
      closed: (code) => {
        if (code === closeCodes.diagramMissing) {
          // The page then says that the diagram is not there.
          this.#page.checkNow();
        }
        if (!finalCodes.has(code)) {
          this.#reconnecting.connectLater();
        }
      },
    });
  }

  #receive(message: LiveServerMessage): void {
    if (message.type === "joined") {
      // What was missed comes as batches behind it.
      this.#reconnecting.worked();
    } else if (message.type === "batch") {
      this.#read();
    } else if (message.type === "reload_needed") {
      this.#connection.close();
      if (message.app_version === undefined) {
        this.#read();
        this.#reconnecting.connectLater();
      }
    }
  }

  #read(): void {
    if (this.#pause !== null) {
      this.#isReadWanted = true;
      return;
    }
    this.#page.checkNow();
    this.#pause = this.#setTimer(() => {
      this.#pause = null;
      if (this.#isReadWanted) {
        this.#isReadWanted = false;
        this.#read();
      }
    }, readAtMostEveryMilliseconds);
  }
}

/** A message, of which a change says only that it is one: with a large diagram in it, reading it whole
 * would hold the page up (DC-01.4). */
export function readMessageType(text: unknown): LiveServerMessage | null {
  return typeof text === "string" && text.startsWith('{"type":"batch"')
    ? ({ type: "batch" } as LiveServerMessage)
    : readMessage(text);
}

/** The revision in an entity tag of the server's, `W/"4-view"`; 0, which none has, when it says none. */
export function revisionOf(entityTag: string | null): number {
  return Number(/^(?:W\/)?"(\d+)/.exec(entityTag ?? "")?.[1] ?? 0);
}

/** Follows the diagram for a page that shows it. Returns what ends that. */
export function followDocsLive(diagramId: string, page: FollowedPage): () => void {
  const follower = new DocsLiveFollower(diagramId, page);
  follower.start();
  return () => follower.stop();
}
