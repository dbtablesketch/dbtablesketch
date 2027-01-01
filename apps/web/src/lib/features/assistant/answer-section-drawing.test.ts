// An answer's section has the same elements as a message of the discussions, however it grew (AI-03.4).
import { render } from "svelte/server";
import { afterAll, beforeAll, expect, test, vi } from "vitest";

import { attackTexts } from "#lib/features/discussions/message-text/attack-texts.ts";
import MessageText from "#lib/features/discussions/message-text/message-text.svelte";
import { readMessageWithoutLinks } from "#lib/features/discussions/message-text/read-message.ts";

import {
  makeSectionDrawing,
  messageTextClass,
  type AnswerButtons,
} from "./answer-section-drawing.ts";
import { AnswerSectionReader } from "./answer-sections.ts";
import { fakeDocument, FakeElement, FakeText } from "./fake-elements.ts";
import { TableNames } from "./named-table.ts";

beforeAll(() => {
  vi.stubGlobal("document", fakeDocument);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const noTables = new TableNames([]);
const orders = { id: "table_1", name: "orders", schema_name: null };

function makeRoot(): FakeElement {
  const root = new FakeElement("div");
  root.setAttribute("class", messageTextClass);
  return root;
}

function makeDrawing(root: FakeElement) {
  const copyCode = new FakeElement("button");
  copyCode.append(new FakeText("Copy"));
  const buttons = { copyCode, locateTable: new FakeElement("button") };
  return makeSectionDrawing(root as unknown as Element, buttons as unknown as AnswerButtons);
}

/** The same text as the discussions show it, without the comments Svelte leaves for the browser. */
function messageHtml(text: string): string {
  const { body } = render(MessageText, { props: { nodes: readMessageWithoutLinks(text) } });
  return body.split(/<!--[^>]*-->/).join("");
}

/** What is drawn, without the button below each block of code, which the discussions do not have. */
function drawnHtml(root: FakeElement): string {
  const blockCount = root.querySelectorAll("pre").length;
  const parts = root.html.split('<div class="-mt-1 flex justify-end"><button>Copy</button></div>');
  expect(parts).toHaveLength(blockCount + 1);
  return parts.join("");
}

/** Draws the text in pieces and compares it after each of them. */
function expectSameWhileItGrows(text: string, pieceLength: number): void {
  const root = makeRoot();
  const draw = makeDrawing(root);
  const reader = new AnswerSectionReader();
  for (let end = pieceLength; end < text.length + pieceLength; end += pieceLength) {
    const written = text.slice(0, end);
    const sections = reader.read(written);
    expect(sections).toHaveLength(1);
    draw(sections[0]!, noTables);
    expect(drawnHtml(root), written).toBe(messageHtml(written));
  }
}

const mixedText = [
  "Here **is *what* there** is, with `code` and\na second line.",
  "- one\n- **two** and `more`\n  1. inside\n  2. of it\n\n     ```sql\n     SELECT 1;\n     ```\n- three",
  "```sql\nSELECT a < b;\n\nSELECT 2;\n```",
  "> A quote\n> - with a list\n>\n> and more",
  "7. seven\n8. eight\n\nHeading\n---\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n<b>as typed</b> & more",
].join("\n\n");

test.each([1, 3, 50, 5_000])(
  "AI-03.4 in pieces of %i characters a section looks as a message that is drawn at once",
  (pieceLength) => {
    expectSameWhileItGrows(mixedText, pieceLength);
  },
);

test.each(attackTexts.filter((text) => text.trim() !== "" && text.length < 2_000))(
  "AI-01.8 an attack is only the text it is in a message: %j",
  (attackText) => {
    expectSameWhileItGrows(attackText, attackText.length);
  },
);

test("AI-03.4 what is drawn stays the same element, and its text only gets what is new", () => {
  const root = makeRoot();
  const draw = makeDrawing(root);
  const reader = new AnswerSectionReader();
  draw(reader.read("First.\n\n- one\n- tw")[0]!, noTables);
  const [paragraph, list] = root.childNodes as FakeElement[];
  const lastItem = list!.lastChild;
  draw(reader.read("First.\n\n- one\n- two\n- three\n\nLast.")[0]!, noTables);
  expect(root.childNodes[0]).toBe(paragraph);
  expect(root.childNodes[1]).toBe(list);
  expect(list!.childNodes[1]).toBe(lastItem);
  expect(lastItem!.textContent).toBe("two");
  expect(root.childNodes).toHaveLength(3);
});

test("AI-06.6 a table's button stays the same element while its paragraph grows, and keeps its focus so", () => {
  const root = makeRoot();
  const draw = makeDrawing(root);
  const reader = new AnswerSectionReader();
  const tables = new TableNames([orders]);
  draw(reader.read("See `orders` fo")[0]!, tables);
  const [button] = root.querySelectorAll("[data-locates-table]");
  expect(button).toBeDefined();
  draw(reader.read("See `orders` for **more**.")[0]!, tables);
  expect(root.querySelectorAll("[data-locates-table]")).toEqual([button]);
  expect(root.querySelectorAll("[data-locates-table]")[0]).toBe(button);
});

test("AI-07.6 another text in the place of a section that was done is drawn anew", () => {
  const root = makeRoot();
  const draw = makeDrawing(root);
  const paragraphs = Array.from(
    { length: 80 },
    (_, number) => `Paragraph ${number} of a long one.`,
  );
  const [done] = new AnswerSectionReader().read(paragraphs.join("\n\n"));
  expect(done!.isDone).toBe(true);
  draw(done!, noTables);
  expect(drawnHtml(root)).toBe(messageHtml(done!.text));
  draw(new AnswerSectionReader().read("Another answer.")[0]!, noTables);
  expect(drawnHtml(root)).toBe(messageHtml("Another answer."));
});

test("AI-06.6 a name turns into a button when its table comes, and back when it goes", () => {
  const root = makeRoot();
  const draw = makeDrawing(root);
  const [section] = new AnswerSectionReader().read(
    "`orders` and `users`\n\n```\norders\n```\n\n- `orders`",
  );
  draw(section!, noTables);
  const withoutTables = root.html;
  const buttons = () => root.querySelectorAll("[data-locates-table]");
  expect(buttons()).toHaveLength(0);

  draw(section!, new TableNames([orders]));
  expect(
    buttons().map((button) => [button.getAttribute("data-locates-table"), button.html]),
  ).toEqual(
    Array.from({ length: 2 }, () => [
      "table_1",
      '<button data-locates-table="table_1">orders</button>',
    ]),
  );
  // The block of code stays code.
  expect(root.querySelectorAll("pre")[0]!.textContent).toBe("orders");

  const [first] = buttons();
  draw(section!, new TableNames([orders]));
  expect(buttons()[0]).toBe(first);

  draw(section!, noTables);
  expect(root.html).toBe(withoutTables);
});
