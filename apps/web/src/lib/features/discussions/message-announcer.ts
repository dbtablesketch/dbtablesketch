// What a screen reader is told of the messages that come into the open thread (DS-02.7): each one
// once, and none of those that were there when the thread was opened or that are older. Several that
// come in shortly after each other are one sentence.
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";

import { plainBeginning } from "./message-text/plain-beginning.ts";
import { runLaterByTimer, type RunLater } from "./undo-offer.svelte.ts";

/** How long others' messages are gathered before they are told. */
export const gatheringMilliseconds = 1_500;

export class MessageAnnouncer {
  readonly #tell: (sentence: string) => void;
  readonly #runLater: RunLater;
  /** The highest number told or there from the start, null before the first reading. */
  #lastNumber: number | null = null;
  /** Others' messages that are not told yet. */
  #gathered: { author: string; beginning: string }[] = [];
  #callOff: (() => void) | null = null;

  constructor(tell: (sentence: string) => void, runLater: RunLater = runLaterByTimer) {
    this.#tell = tell;
    this.#runLater = runLater;
  }

  /** Takes the messages as they are now, and tells what is new. */
  take(messages: DiscussionMessage[], userId: string): void {
    const lastNumber = this.#lastNumber;
    this.#lastNumber = Math.max(lastNumber ?? 0, messages.at(-1)?.number ?? 0);
    if (lastNumber === null) {
      return;
    }
    let isOwnSent = false;
    for (const { number, author, text, mentions } of messages) {
      if (number <= lastNumber || text === null) {
        continue;
      }
      if (author?.id === userId) {
        isOwnSent = true;
      } else {
        this.#gathered.push({
          author: author?.name ?? discussionMessages.deletedAccount,
          beginning: plainBeginning(text, mentions),
        });
      }
    }
    if (isOwnSent) {
      // The person knows what they wrote, and only has to hear that it arrived.
      this.#tell(discussionMessages.messageSent);
    }
    if (this.#gathered.length > 0) {
      this.#callOff ??= this.#runLater(() => this.#tellGathered(), gatheringMilliseconds);
    }
  }

  /** The thread is left: what is not told yet never is. */
  stop(): void {
    this.#callOff?.();
    this.#callOff = null;
    this.#gathered = [];
  }

  #tellGathered(): void {
    const [first, ...others] = this.#gathered;
    this.stop();
    if (first !== undefined) {
      this.#tell(
        others.length === 0
          ? discussionMessages.messageFrom(first.author, first.beginning)
          : discussionMessages.severalMessages(others.length + 1),
      );
    }
  }
}
