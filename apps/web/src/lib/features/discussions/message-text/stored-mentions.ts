// The mentions in a stored text (DS-09.1), for whoever only reads it. What a field does with them is in
// `mention-text.ts`.
import { messageTextMessages } from "#lib/i18n/message-text-messages.ts";
import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

/** Stands in the text in place of the id of an account that was deleted. */
const deletedAccountId = "deleted";

export const shownMention = (person: DiscussionParticipant): string => `@${person.name}`;

/** The people a stored text mentions, among those that came with it, and the text between them. */
export function splitAtMentions(
  storedText: string,
  people: readonly DiscussionParticipant[],
): (string | DiscussionParticipant)[] {
  const pieces: (string | DiscussionParticipant)[] = [];
  let pieceStart = 0;
  for (const found of storedText.matchAll(/@\{([^{}\s]+)\}/g)) {
    const [mention, id] = found;
    const person =
      id === deletedAccountId
        ? { id, name: messageTextMessages.deletedAccount }
        : people.find((known) => known.id === id);
    // An id that did not come with the text is text like any other.
    if (person !== undefined) {
      pieces.push(storedText.slice(pieceStart, found.index), person);
      pieceStart = found.index + mention.length;
    }
  }
  pieces.push(storedText.slice(pieceStart));
  return pieces.filter((piece) => piece !== "");
}

/** A stored text with names in place of the ids, where only text can stand. */
export const withNames = (storedText: string, people: readonly DiscussionParticipant[]): string =>
  splitAtMentions(storedText, people)
    .map((piece) => (typeof piece === "string" ? piece : shownMention(piece)))
    .join("");
