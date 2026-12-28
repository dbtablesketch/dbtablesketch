// The batches that went over a live connection and have no answer. One that is too long for the
// server closes every connection it is sent over, so it must not be sent again and again
// (09-core-interface.md, Limits).
import type { Id } from "@dbtablesketch/core-protocol";

import { closeCodes } from "./live-connection.ts";

/**
 * A message that the server stops reading is more than 1 MiB too long, which is at least this many
 * characters. The browser may tell of it as of a lost network.
 */
export const fewestCharactersTooLong = Math.floor((1024 * 1024) / 3);

/** How often a batch of that length is sent when the connection is lost each time. */
export const mostLostSends = 3;

export class SentBatches {
  /** The length in characters of each batch without an answer on this connection, by its id. */
  readonly #lengths = new Map<Id, number>();
  /** How often the connection was lost with a long batch unanswered, by the batch's id. */
  readonly #lostSends = new Map<Id, number>();

  sent(batchId: Id, length: number): void {
    this.#lengths.set(batchId, length);
  }

  /** Whether it was sent over this connection and has no answer. */
  isOnItsWay(batchId: Id): boolean {
    return this.#lengths.has(batchId);
  }

  /** The server answered the batch. Tells whether it was sent over this connection. */
  answered(batchId: Id): boolean {
    this.#lostSends.delete(batchId);
    return this.#lengths.delete(batchId);
  }

  /**
   * The connection ended, and what has no answer will be sent over the next one. Gives the batch that
   * must not be, if there is one.
   */
  connectionEnded(code: number): Id | null {
    const [longest] = [...this.#lengths].sort(([, length], [, other]) => other - length);
    this.#lengths.clear();
    if (longest === undefined || longest[1] < fewestCharactersTooLong) {
      return null;
    }
    const [batchId] = longest;
    const lostSends = (this.#lostSends.get(batchId) ?? 0) + 1;
    if (code === closeCodes.messageTooLarge || lostSends >= mostLostSends) {
      this.#lostSends.delete(batchId);
      return batchId;
    }
    this.#lostSends.set(batchId, lostSends);
    return null;
  }

  /** Another document is open, and nothing of the one before is sent again. */
  forget(): void {
    this.#lengths.clear();
    this.#lostSends.clear();
  }
}
