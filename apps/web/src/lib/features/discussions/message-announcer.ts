// What a screen reader is told of the messages that come into the open thread (DS-02.7): each one
// once, and none of those that were there when the thread was opened or that are older.
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type { DiscussionMessage } from "#lib/server-api/discussions-client.ts";

import { plainBeginning } from "./message-text/plain-beginning.ts";

export class MessageAnnouncer {
  /** The highest number told or there from the start, null before the first reading. */
  #lastNumber: number | null = null;

  /** Takes the messages as they are now and answers what is new, null for nothing. */
  newsIn(messages: DiscussionMessage[], userId: string): string | null {
    const lastNumber = this.#lastNumber;
    this.#lastNumber = Math.max(lastNumber ?? 0, messages.at(-1)?.number ?? 0);
    if (lastNumber === null) {
      return null;
    }
    const news = messages.flatMap((message) =>
      message.number > lastNumber && message.text !== null
        ? [announcementOf(message, message.text, userId)]
        : [],
    );
    return news.length === 0 ? null : news.join("\n");
  }
}

function announcementOf(message: DiscussionMessage, text: string, userId: string): string {
  // The person knows what they wrote, and only has to hear that it arrived.
  return message.author?.id === userId
    ? discussionMessages.messageSent
    : discussionMessages.messageFrom(
        message.author?.name ?? discussionMessages.deletedAccount,
        plainBeginning(text),
      );
}
