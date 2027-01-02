// Mentions in the text of a message (DS-09.1). It is stored with `@{account id}` for each, so the name
// that shows is the one the account has now. In the field a mention is `@Name`, and what was chosen is
// known by its place: a name can hold any character, and two people can have the same one.
import type {
  DiscussionMessage,
  DiscussionParticipant,
} from "#lib/server-api/discussions-client.ts";

import { shownMention, splitAtMentions } from "./message-text/stored-mentions.ts";

/** As many characters of a first message as the server's list has. */
const beginningLength = 300;

/** Somebody mentioned in the text of a field, whose `@Name` begins at `start`. */
type PlacedMention = { start: number; person: DiscussionParticipant };

/** What stands in a field. The mentions are in their order. */
export type FieldText = { text: string; mentions: readonly PlacedMention[] };

export const emptyFieldText: FieldText = { text: "", mentions: [] };

const endOf = ({ start, person }: PlacedMention): number => start + shownMention(person).length;

/** A stored text as a field shows it. */
export function fieldTextOf(
  storedText: string,
  people: readonly DiscussionParticipant[],
): FieldText {
  let text = "";
  const mentions: PlacedMention[] = [];
  // The field has no other line break, and with one the places would be off after the first edit.
  for (const piece of splitAtMentions(storedText.replace(/\r\n?/g, "\n"), people)) {
    if (typeof piece === "string") {
      text += piece;
    } else {
      mentions.push({ start: text.length, person: piece });
      text += shownMention(piece);
    }
  }
  return { text, mentions };
}

/** What a field shows as it is sent and stored. */
export function storedTextOf({ text, mentions }: FieldText): string {
  let storedText = "";
  let pieceStart = 0;
  for (const mention of mentions) {
    storedText += `${text.slice(pieceStart, mention.start)}@{${mention.person.id}}`;
    pieceStart = endOf(mention);
  }
  return storedText + text.slice(pieceStart);
}

/**
 * The field after its text was edited: the mentions move with the text, and one that was edited itself is
 * plain text from then on. The cursor, where it is known, stands at the end of what was put in or taken
 * out, which tells two equal names apart.
 */
export function editedField(
  before: FieldText,
  text: string,
  cursor: number | null = null,
): FieldText {
  if (before.mentions.length === 0 || text === before.text) {
    return { text, mentions: before.mentions };
  }
  const shorterLength = Math.min(before.text.length, text.length);
  const isAfterCursorUnchanged = cursor !== null && before.text.endsWith(text.slice(cursor));
  let sameAtEnd = isAfterCursorUnchanged ? text.length - cursor : 0;
  let sameAtStart = 0;
  while (
    sameAtStart < shorterLength - sameAtEnd &&
    text[sameAtStart] === before.text[sameAtStart]
  ) {
    sameAtStart += 1;
  }
  while (
    !isAfterCursorUnchanged &&
    sameAtEnd < shorterLength - sameAtStart &&
    text.at(-1 - sameAtEnd) === before.text.at(-1 - sameAtEnd)
  ) {
    sameAtEnd += 1;
  }
  const editEnd = before.text.length - sameAtEnd;
  const movedBy = text.length - before.text.length;
  return {
    text,
    mentions: before.mentions.flatMap((mention) => {
      if (endOf(mention) <= sameAtStart) {
        return [mention];
      }
      return mention.start >= editEnd ? [{ ...mention, start: mention.start + movedBy }] : [];
    }),
  };
}

/** The field with this person mentioned where their `@Name` stands already. */
export function withMention(
  { text, mentions }: FieldText,
  start: number,
  person: DiscussionParticipant,
): FieldText {
  if (!text.startsWith(shownMention(person), start)) {
    return { text, mentions };
  }
  const others = mentions.filter((mention) => mention.start !== start);
  return {
    text,
    mentions: [...others, { start, person }].sort((first, second) => first.start - second.start),
  };
}

/** Both texts with an empty line between them. */
export function joinedFieldTexts(first: FieldText, second: FieldText): FieldText {
  const textBefore = `${first.text}\n\n`;
  const moved = second.mentions.map(({ start, person }) => ({
    start: start + textBefore.length,
    person,
  }));
  return { text: textBefore + second.text, mentions: [...first.mentions, ...moved] };
}

export const isSameFieldText = (first: FieldText, second: FieldText): boolean =>
  first.text === second.text && storedTextOf(first) === storedTextOf(second);

/** How a first message begins, as the server's list has it. */
export function beginningOfMessage({
  text,
  mentions,
}: Pick<DiscussionMessage, "text" | "mentions">): {
  firstMessageBeginning: string | null;
  firstMessageMentions: DiscussionParticipant[];
} {
  if (text === null) {
    return { firstMessageBeginning: null, firstMessageMentions: [] };
  }
  const characters = [...text];
  const beginning = characters.slice(0, beginningLength).join("");
  const firstMessageBeginning =
    characters.length < beginningLength ? beginning : withoutCutMention(beginning);
  return {
    firstMessageBeginning,
    firstMessageMentions: mentions.filter(({ id }) => firstMessageBeginning.includes(`@{${id}}`)),
  };
}

/** A text that was cut without a mention that the cut went through at its end. */
export const withoutCutMention = (beginning: string): string =>
  beginning.replace(/@(?:\{[0-9A-Za-z-]{0,36})?$/, "");
