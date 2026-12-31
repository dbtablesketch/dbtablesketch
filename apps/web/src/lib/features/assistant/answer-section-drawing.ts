// The elements of an answer's section (AI-03.4). They are the same as those of `message-text.svelte`, which
// the test beside this file compares, but nothing is kept for each of them: with a component for every word
// in bold and every item, a long answer has the browser's garbage collector walk through so much that the
// page stands still. The two buttons in an answer have no listener of their own (`pressedButtonIn`).
// Each element is made here by its name, so nothing an answer says becomes one by itself (AI-01.8).
import type {
  InlineNode,
  MessageNode,
} from "#lib/features/discussions/message-text/message-nodes.ts";
import { messageTextMessages } from "#lib/i18n/message-text-messages.ts";

import type { AnswerSection } from "./answer-sections.ts";
import type { TableNames } from "./named-table.ts";

/** The buttons in an answer as their components draw them, to make copies of. */
export type AnswerButtons = { copyCode: Element; locateTable: Element };

/** What a press in an answer asks for. */
export type PressedButton = { copiedCode: string } | { tableId: string };

const tableIdAttribute = "data-locates-table";

/** The one element of a template, without the comments and empty texts that a component leaves in it. */
export function elementOfTemplate(template: HTMLTemplateElement): Element {
  const element = document.importNode(template.content.firstElementChild!, true);
  removePlaceholders(element);
  return element;
}

function removePlaceholders(parent: Node): void {
  for (const child of [...parent.childNodes]) {
    const isEmptyText = child.nodeType === Node.TEXT_NODE && child.textContent === "";
    if (child.nodeType === Node.COMMENT_NODE || isEmptyText) {
      child.remove();
    } else {
      removePlaceholders(child);
    }
  }
}

/** The button of an answer that was pressed, by pointer or by keyboard, and null for anything else. */
export function pressedButtonIn(event: Event): PressedButton | null {
  const button = (event.target as Element).closest("button");
  if (button === null) {
    return null;
  }
  const tableId = button.getAttribute(tableIdAttribute);
  return tableId === null
    ? { copiedCode: button.parentElement?.previousElementSibling?.textContent ?? "" }
    : { tableId };
}

/** How many elements a block is: code has its button in one of its own. */
const elementCountOf = (node: MessageNode): number => (node.type === "codeBlock" ? 2 : 1);

/** Draws one section again and again while it grows. What is there stays, and only gets what is new. */
export class AnswerSectionDrawing {
  readonly #root: Element;
  readonly #buttons: AnswerButtons;
  #tableNames: TableNames;
  #section: AnswerSection | null = null;
  /** What is drawn, while more of it can come. A section that is done is read again if it is ever needed. */
  #drawnNodes: readonly MessageNode[] | null = null;
  /** Each code in a line, and the table that it was drawn as. */
  readonly #tableIdsByCode = new Map<string, string | null>();

  constructor(root: Element, buttons: AnswerButtons, tableNames: TableNames) {
    this.#root = root;
    this.#buttons = buttons;
    this.#tableNames = tableNames;
  }

  draw(section: AnswerSection, tableNames: TableNames): void {
    if (tableNames !== this.#tableNames) {
      this.#tableNames = tableNames;
      this.#drawChangedNames();
    }
    if (section === this.#section) {
      return;
    }
    if (this.#drawnNodes === null) {
      this.#root.replaceChildren();
    }
    const { nodes } = section;
    this.#updateBlocks(this.#root, this.#drawnNodes ?? [], nodes);
    this.#section = section;
    this.#drawnNodes = section.isDone ? null : nodes;
    if (section.isDone) {
      section.forgetNodes();
    }
  }

  /** A table that came, went or got another name: its name in the text turns into a button, or back. */
  #drawChangedNames(): void {
    const changedCodes = new Set<string>();
    for (const [code, tableId] of this.#tableIdsByCode) {
      if (this.#tableNames.find(code) !== tableId) {
        changedCodes.add(code);
      }
    }
    if (changedCodes.size === 0) {
      return;
    }
    for (const element of this.#root.querySelectorAll(`code, [${tableIdAttribute}]`)) {
      const code = element.textContent;
      if (changedCodes.has(code) && element.parentElement?.tagName !== "PRE") {
        element.replaceWith(this.#drawCode(code));
      }
    }
  }

  #updateBlocks(
    parent: Element,
    earlierNodes: readonly MessageNode[],
    nodes: readonly MessageNode[],
  ): void {
    let place = 0;
    for (const [index, node] of nodes.entries()) {
      const earlierNode = earlierNodes[index];
      if (earlierNode === undefined) {
        parent.append(...this.#drawBlock(node));
      } else if (earlierNode !== node) {
        const element = parent.childNodes[place] as Element;
        if (!this.#updateBlock(element, earlierNode, node)) {
          if (earlierNode.type === "codeBlock") {
            element.nextSibling?.remove();
          }
          element.replaceWith(...this.#drawBlock(node));
        }
      }
      place += elementCountOf(node);
    }
    removeFrom(parent, place);
  }

  /** False for another kind of block, which has to take the place of the element. */
  #updateBlock(element: Element, earlierNode: MessageNode, node: MessageNode): boolean {
    if (earlierNode.type === "paragraph" && node.type === "paragraph") {
      this.#updateInline(element, earlierNode.children, node.children);
      return true;
    }
    if (earlierNode.type === "codeBlock" && node.type === "codeBlock") {
      updateText(element.firstChild!.firstChild as Text, node.text);
      return true;
    }
    if (earlierNode.type === "quote" && node.type === "quote") {
      this.#updateBlocks(element.firstChild as Element, earlierNode.children, node.children);
      return true;
    }
    if (earlierNode.type === "list" && node.type === "list" && earlierNode.start === node.start) {
      for (const [index, item] of node.items.entries()) {
        const earlierItem = earlierNode.items[index];
        if (earlierItem === undefined) {
          element.append(this.#drawItem(item));
        } else {
          const itemText = element.childNodes[index]!.firstChild as Element;
          this.#updateBlocks(itemText, earlierItem, item);
        }
      }
      removeFrom(element, node.items.length);
      return true;
    }
    return false;
  }

  /** Each of these nodes is exactly one on the page. */
  #updateInline(
    parent: Element,
    earlierNodes: readonly InlineNode[],
    nodes: readonly InlineNode[],
  ): void {
    for (const [index, node] of nodes.entries()) {
      const earlierNode = earlierNodes[index];
      if (earlierNode === undefined) {
        parent.append(this.#drawInline(node));
        continue;
      }
      const drawn = parent.childNodes[index]!;
      if (earlierNode.type === "text" && node.type === "text") {
        updateText(drawn as Text, node.text);
      } else if (
        (earlierNode.type === "bold" && node.type === "bold") ||
        (earlierNode.type === "italic" && node.type === "italic")
      ) {
        this.#updateInline(drawn as Element, earlierNode.children, node.children);
      } else if (!isSameLeaf(earlierNode, node)) {
        drawn.replaceWith(this.#drawInline(node));
      }
    }
    removeFrom(parent, nodes.length);
  }

  #drawBlock(node: MessageNode): Element[] {
    switch (node.type) {
      case "paragraph": {
        const paragraph = makeElement("p", "whitespace-pre-wrap", { dir: "auto" });
        paragraph.append(...node.children.map((child) => this.#drawInline(child)));
        return [paragraph];
      }
      case "codeBlock": {
        // A wide one scrolls, so the keyboard has to reach it.
        const block = makeElement(
          "pre",
          "overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono text-xs wrap-normal focus-visible:outline-2 focus-visible:outline-ring",
          {
            dir: "auto",
            role: "group",
            "aria-label": messageTextMessages.codeBlock,
            tabindex: "0",
          },
        );
        const code = makeElement("code");
        code.append(document.createTextNode(node.text));
        block.append(code);
        const actions = makeElement("div", "-mt-1 flex justify-end");
        actions.append(this.#buttons.copyCode.cloneNode(true));
        return [block, actions];
      }
      case "quote": {
        const quote = makeElement("blockquote", "border-s-2 ps-3 text-muted-foreground", {
          dir: "auto",
        });
        quote.append(this.#drawText(node.children));
        return [quote];
      }
      case "list": {
        const list =
          node.start === null
            ? makeElement("ul", "list-disc ps-6", { dir: "auto" })
            : makeElement("ol", "list-decimal ps-6", { dir: "auto", start: String(node.start) });
        list.append(...node.items.map((item) => this.#drawItem(item)));
        return [list];
      }
    }
  }

  #drawItem(nodes: readonly MessageNode[]): Element {
    const item = makeElement("li", "", { dir: "auto" });
    item.append(this.#drawText(nodes));
    return item;
  }

  #drawText(nodes: readonly MessageNode[]): Element {
    const text = makeElement("div", messageTextClass);
    text.append(...nodes.flatMap((node) => this.#drawBlock(node)));
    return text;
  }

  #drawInline(node: InlineNode): Node {
    switch (node.type) {
      case "text":
        return document.createTextNode(node.text);
      case "break":
        return makeElement("br");
      case "code":
        return this.#drawCode(node.text);
      case "bold":
      case "italic": {
        const element =
          node.type === "bold" ? makeElement("strong", "font-semibold") : makeElement("em");
        element.append(...node.children.map((child) => this.#drawInline(child)));
        return element;
      }
      // An answer is read without links (AI-01.8) and mentions nobody, so these are only words.
      case "link": {
        const words = makeElement("span");
        words.append(...node.children.map((child) => this.#drawInline(child)));
        return words;
      }
      case "mention":
        return document.createTextNode(`@${node.name}`);
    }
  }

  #drawCode(code: string): Element {
    const tableId = this.#tableNames.find(code);
    this.#tableIdsByCode.set(code, tableId);
    const element =
      tableId === null
        ? makeElement("code", "rounded-sm bg-muted px-1 py-0.5 font-mono text-xs")
        : (this.#buttons.locateTable.cloneNode(true) as Element);
    if (tableId !== null) {
      element.setAttribute(tableIdAttribute, tableId);
    }
    element.textContent = code;
    return element;
  }
}

/** The classes around the blocks of a text. */
export const messageTextClass = "flex min-w-0 flex-col gap-2 text-sm wrap-anywhere";

function makeElement(
  name: string,
  className = "",
  attributes: Readonly<Record<string, string>> = {},
): Element {
  const element = document.createElement(name);
  for (const [attributeName, value] of Object.entries(attributes)) {
    element.setAttribute(attributeName, value);
  }
  if (className !== "") {
    element.setAttribute("class", className);
  }
  return element;
}

/** Adds what is new at the end where it can, since a text that is set anew loses what is selected in it. */
function updateText(drawn: Text, text: string): void {
  const drawnText = drawn.data;
  if (text === drawnText) {
    return;
  }
  if (text.startsWith(drawnText)) {
    drawn.appendData(text.slice(drawnText.length));
  } else {
    drawn.data = text;
  }
}

function isSameLeaf(node: InlineNode, other: InlineNode): boolean {
  if (node.type === "code" && other.type === "code") {
    return node.text === other.text;
  }
  return node.type === "break" && other.type === "break";
}

function removeFrom(parent: Element, count: number): void {
  while (parent.childNodes.length > count) {
    parent.lastChild!.remove();
  }
}
