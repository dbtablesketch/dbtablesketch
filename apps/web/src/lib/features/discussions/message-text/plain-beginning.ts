// The first words of a message for the list of discussions: one line, without the marks.
import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

import { withoutCutMention } from "../mention-text.ts";
import type { InlineNode, MessageNode } from "./message-nodes.ts";
import { readMessage } from "./read-message.ts";

/** As much of a message as is read for its beginning, so a long list costs little. */
const readLength = 1000;

const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** At most `maximumLength` characters as a person counts them: an emoji is never cut in two. */
export function plainBeginning(
  text: string,
  mentions: readonly DiscussionParticipant[] = [],
  maximumLength = 120,
): string {
  const trimmedText = text.trim();
  const isReadInPart = trimmedText.length > readLength;
  const readText = trimmedText.slice(0, readLength);
  const line = readMessage(isReadInPart ? withoutCutMention(readText) : readText, mentions)
    .map(blockText)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  let characterCount = 0;
  for (const { index } of characters.segment(line)) {
    if (characterCount === maximumLength) {
      return `${line.slice(0, index).trimEnd()}…`;
    }
    characterCount += 1;
  }
  return isReadInPart ? `${line}…` : line;
}

function blockText(block: MessageNode): string {
  switch (block.type) {
    case "paragraph":
      return block.children.map(inlineText).join("");
    case "codeBlock":
      return block.text;
    case "quote":
      return block.children.map(blockText).join(" ");
    case "list":
      return block.items.map((item) => item.map(blockText).join(" ")).join(" ");
  }
}

function inlineText(inline: InlineNode): string {
  switch (inline.type) {
    case "text":
    case "code":
      return inline.text;
    case "mention":
      return `@${inline.name}`;
    case "break":
      return " ";
    case "bold":
    case "italic":
    case "link":
      return inline.children.map(inlineText).join("");
  }
}
