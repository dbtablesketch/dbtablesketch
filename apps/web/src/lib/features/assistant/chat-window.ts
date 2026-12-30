// How much of a chat the assistant gets and how much the browser keeps (AI-09.4).
import type { ChatMessage } from "./assistant-chat.ts";

/** The most characters of a chat that are sent, counted as the server counts them (`question.rs`). */
export const mostSentCharacters = 60_000;

/** How many messages of a chat stay in the storage. */
export const mostKeptMessages = 200;

type SentMessage = Pick<ChatMessage, "author" | "text">;

/**
 * Where the newest messages begin that fit into a question: whole ones only, and beginning with one of
 * the person's, as the server sends them on. The number of messages when none fits.
 */
export function firstSentIndex(messages: readonly SentMessage[]): number {
  let charactersLeft = mostSentCharacters;
  let firstIndex = messages.length;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const { author, text } = messages[index]!;
    charactersLeft -= characterCount(text);
    if (charactersLeft < 0) {
      break;
    }
    if (author === "person" && text.trim() !== "") {
      firstIndex = index;
    }
  }
  return firstIndex;
}

/** In code points. */
function characterCount(text: string): number {
  // The second unit of a pair counts for nothing.
  return text.length - (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0);
}
