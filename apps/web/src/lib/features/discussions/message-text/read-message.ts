// A message's text into the nodes the panel draws (DS-10.1). The Markdown parser gives a tree; the
// few node types named here become this app's own nodes and every other one shows as the characters
// typed. Nothing here writes text: a message is stored and changed exactly as typed.
import type { Nodes, PhrasingContent, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmAutolinkLiteralFromMarkdown } from "mdast-util-gfm-autolink-literal";
import { gfmAutolinkLiteral } from "micromark-extension-gfm-autolink-literal";

import { isSlowToRead, maximumDepth } from "./is-slow-to-read.ts";
import type { InlineNode, MessageNode, TextNode } from "./message-nodes.ts";
import { safeAddress } from "./safe-address.ts";

const syntaxExtensions = [gfmAutolinkLiteral()];
// Without the extension's second search through the finished tree: it calls itself for each level
// of nesting, and the links it makes have no position in the text.
const treeExtensions = [{ ...gfmAutolinkLiteralFromMarkdown(), transforms: [] }];

export function readMessage(text: string): MessageNode[] {
  // The parser leaves out a byte order mark, and its positions would then be one off.
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (isSlowToRead(source)) {
    return [{ type: "paragraph", children: [{ type: "text", text: source }] }];
  }
  const tree = fromMarkdown(source, {
    extensions: syntaxExtensions,
    mdastExtensions: treeExtensions,
  });
  return new MessageReader(source).readBlocks(tree.children, 1);
}

class MessageReader {
  readonly #source: string;

  constructor(source: string) {
    this.#source = source;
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
          return { type: "codeBlock", text: block.value };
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
    return { type: "paragraph", children: [this.#asTyped(block)] };
  }

  #readInlines(inlines: PhrasingContent[], depth: number, isInLink: boolean): InlineNode[] {
    return inlines.flatMap((inline) => this.#readInline(inline, depth, isInLink));
  }

  #readInline(inline: PhrasingContent, depth: number, isInLink: boolean): InlineNode[] {
    if (inline.type === "text") {
      return textWithBreaks(inline.value);
    }
    if (depth <= maximumDepth) {
      switch (inline.type) {
        case "break":
          return [{ type: "break" }];
        case "inlineCode":
          return [{ type: "code", text: inline.value }];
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
          const address = isInLink ? null : safeAddress(inline.url);
          if (address !== null) {
            const children = this.#readInlines(inline.children, depth + 1, true);
            return [{ type: "link", address, children }];
          }
        }
      }
    }
    return [this.#asTyped(inline)];
  }

  /** The characters the node was read from. */
  #asTyped(node: Nodes): TextNode {
    if (node.type === "html") {
      // The same characters, but without the `>` of a quote around it on each line.
      return { type: "text", text: node.value };
    }
    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset ?? start;
    return { type: "text", text: this.#source.slice(start, end) };
  }
}

/** Markdown reads a line break in a paragraph as a space; to the person who typed it, it is one. */
function textWithBreaks(text: string): InlineNode[] {
  return text
    .split("\n")
    .flatMap((line, index): InlineNode[] => [
      ...(index === 0 ? [] : [{ type: "break" } as const]),
      ...(line === "" ? [] : [{ type: "text", text: line } as const]),
    ]);
}
