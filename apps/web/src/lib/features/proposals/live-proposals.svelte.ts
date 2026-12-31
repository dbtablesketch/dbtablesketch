// What the live connection says of the open diagram's proposals (PR-02.2). A message is not kept and does
// not have all that a row shows, so for the panel each one only asks to read again, at most once a second: in which
// order it comes with a save, a reload or a change of access makes no difference.
import type { LiveJoinedMessage, LiveProposalMessage } from "@dbtablesketch/core-protocol";

/** A message about proposals, or null when the connection is gone. */
export type LiveProposalNews = LiveJoinedMessage | LiveProposalMessage | null;

/** The least time from one reading to the next. */
export const millisecondsBetweenReadings = 1_000;

export type LiveProposalsPorts = {
  /** Reads the number and, once the panel is there, what it shows. */
  read: () => void;
  /** Whether the proposals are within the person's reach. */
  canRead: () => boolean;
  /** Somebody applied a proposal, maybe this person. */
  tellApplied: (message: LiveProposalMessage, ownUserId: string) => void;
};

export class LiveProposals {
  /** Whether each write is told, an own one too, so that none has to be asked for. */
  isFollowing = $state(false);

  readonly #ports: LiveProposalsPorts;
  #lastReadAt = Number.NEGATIVE_INFINITY;
  #timer: ReturnType<typeof setTimeout> | null = null;
  /** Whose connection it is; null before it has joined. */
  #ownUserId: string | null = null;

  constructor(ports: LiveProposalsPorts) {
    this.#ports = ports;
  }

  take(news: LiveProposalNews): void {
    if (news === null) {
      this.isFollowing = false;
      return;
    }
    if (news.type === "joined") {
      this.isFollowing = true;
      this.#ownUserId = news.user_id;
    } else if (news.change === "applied" && this.#ownUserId !== null && this.#ports.canRead()) {
      this.#ports.tellApplied(news, this.#ownUserId);
    }
    this.readSoon();
  }

  /** Reads now, or once a second has passed since the last time. */
  readSoon(): void {
    if (this.#timer !== null) {
      return;
    }
    const wait = this.#lastReadAt + millisecondsBetweenReadings - performance.now();
    if (wait <= 0) {
      this.#read();
      return;
    }
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.#read();
    }, wait);
  }

  /** Drops the reading that waits for its time. */
  stop(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  #read(): void {
    if (this.#ports.canRead()) {
      this.#lastReadAt = performance.now();
      this.#ports.read();
    }
  }
}
