// A message's text into the nodes the panel draws (DS-10.1). The Markdown parser gives a tree; the
// few node types named here become this app's own nodes and every other one shows as the characters
// typed. Nothing here writes text: a message is stored and changed exactly as typed.
import type { Nodes, PhrasingContent, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmAutolinkLiteralFromMarkdown } from "mdast-util-gfm-autolink-literal";
import { gfmAutolinkLiteral } from "micromark-extension-gfm-autolink-literal";

import type { DiscussionParticipant } from "#lib/server-api/discussions-client.ts";

import { isSlowToRead, maximumDepth } from "./is-slow-to-read.ts";
import type { InlineNode, MessageNode } from "./message-nodes.ts";
import { safeAddress } from "./safe-address.ts";
import { splitAtMentions, withNames } from "./stored-mentions.ts";

const syntaxExtensions = [gfmAutolinkLiteral()];
// Without the extension's second search through the finished tree: it calls itself for each level
// of nesting, and the links it makes have no position in the text.
const treeExtensions = [{ ...gfmAutolinkLiteralFromMarkdown(), transforms: [] }];

/** `mentions` are the people who came with the text, and `readerId` is the account of who reads it. */
export function readMessage(
  text: string,
  mentions: readonly DiscussionParticipant[] = [],
  readerId: string | null = null,
): MessageNode[] {
  return readText(text, mentions, readerId, true);
}

/** The same without mentions and links, whose characters show as typed (AI-01.8). */
export function readMessageWithoutLinks(text: string): MessageNode[] {
  return readText(text, [], null, false);
}

function readText(
  text: string,
  mentions: readonly DiscussionParticipant[],
  readerId: string | null,
  hasLinks: boolean,
): MessageNode[] {
  // The parser leaves out a byte order mark, and its positions would then be one off.
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const reader = new MessageReader(source, mentions, readerId, hasLinks);
  if (isSlowToRead(source)) {
    return [{ type: "paragraph", children: reader.withMentions(source) }];
  }
  const tree = fromMarkdown(source, {
    extensions: syntaxExtensions,
    mdastExtensions: treeExtensions,
  });
  return reader.readBlocks(tree.children, 1);
}

class MessageReader {
  readonly #source: string;

  readonly #mentions: readonly DiscussionParticipant[];
  readonly #readerId: string | null;
  readonly #hasLinks: boolean;

  constructor(
    source: string,
    mentions: readonly DiscussionParticipant[],
    readerId: string | null,
    hasLinks: boolean,
  ) {
    this.#source = source;
    this.#mentions = mentions;
    this.#readerId = readerId;
    this.#hasLinks = hasLinks;
  }

  /** Characters to show, with each mention as a node of its own. */
  withMentions(text: string): InlineNode[] {
    return splitAtMentions(text, this.#mentions).map((piece) =>
      typeof piece === "string"
        ? { type: "text", text: piece }
        : { type: "mention", name: piece.name, isReader: piece.id === this.#readerId },
    );
  }

  readBlocks(blocks: RootContent[], depth: number): MessageNode[] {
    return blocks.map((block) => this.#readBlock(block, depth));
  }

  #readBlock(block: RootContent, depth: number): MessageNode {
    if (depth <= maximumDepth) {
      switch (block.type) {
        case "paragraph":
          return { type: "paragraph", children: this.#readInlines(block.children, depth, false) };
        case "code":
          return { type: "codeBlock", text: withNames(block.value, this.#mentions) };
        case "blockquote":
          return { type: "quote", children: this.readBlocks(block.children, depth + 1) };
        case "list":
          return {
            type: "list",
            start: block.ordered === true ? (block.start ?? 1) : null,
            items: block.children.map((item) => this.readBlocks(item.children, depth + 1)),
          };
      }
    }
    return { type: "paragraph", children: this.#asTyped(block) };
  }

  #readInlines(inlines: PhrasingContent[], depth: number, isInLink: boolean): InlineNode[] {
    return inlines.flatMap((inline) => this.#readInline(inline, depth, isInLink));
  }

  #readInline(inline: PhrasingContent, depth: number, isInLink: boolean): InlineNode[] {
    if (inline.type === "text") {
      return this.#textWithBreaks(inline.value);
    }
    if (depth <= maximumDepth) {
      switch (inline.type) {
        case "break":
          return [{ type: "break" }];
        case "inlineCode":
          return [{ type: "code", text: withNames(inline.value, this.#mentions) }];
        case "strong":
          return [
            { type: "bold", children: this.#readInlines(inline.children, depth + 1, isInLink) },
          ];
        case "emphasis":
          return [
            { type: "italic", children: this.#readInlines(inline.children, depth + 1, isInLink) },
          ];
        case "link": {
          // `[<https://a.example>](https://b.example)` would be a link in a link.
          const address = isInLink || !this.#hasLinks ? null : safeAddress(inline.url);
          if (address !== null) {
            const children = this.#readInlines(inline.children, depth + 1, true);
            return [{ type: "link", address, children }];
          }
        }
      }
    }
    return this.#asTyped(inline);
  }

  /** The characters the node was read from. */
  #asTyped(node: Nodes): InlineNode[] {
    if (node.type === "html") {
      // The same characters, but without the `>` of a quote around it on each line.
      return this.withMentions(node.value);
    }
    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset ?? start;
    return this.withMentions(this.#source.slice(start, end));
  }

  /** Markdown reads a line break in a paragraph as a space; to the person who typed it, it is one. */
  #textWithBreaks(text: string): InlineNode[] {
    return text
      .split("\n")
      .flatMap((line, index): InlineNode[] => [
        ...(index === 0 ? [] : [{ type: "break" } as const]),
        ...this.withMentions(line),
      ]);
  }
}
