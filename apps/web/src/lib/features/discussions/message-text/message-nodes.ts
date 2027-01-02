// What a message's text can become on the page (DS-10.1). The components know these nodes alone, so
// nothing a parser might add can reach the page by itself.

/**
 * Characters to show. In characters shown as typed (a heading, a table, HTML) this can hold line
 * breaks and runs of spaces, which stay as they are.
 */
export type TextNode = { type: "text"; text: string };

export type InlineNode =
  | TextNode
  | { type: "break" }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "code"; text: string }
  /** Somebody mentioned, by the name they have now (DS-09.1). `isReader` for whoever reads it. */
  | { type: "mention"; name: string; isReader: boolean }
  /** `address` comes from `safeAddress`, never straight from the message. */
  | { type: "link"; address: string; children: InlineNode[] };

export type MessageNode =
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "codeBlock"; text: string }
  | { type: "quote"; children: MessageNode[] }
  /** `start` is the first number of a numbered list, and null for a bulleted one. */
  | { type: "list"; start: number | null; items: MessageNode[][] };
