// A long answer read in sections is what the parser makes of it as a whole.
import { expect, test } from "vitest";

import { readMessageWithoutLinks } from "#lib/features/discussions/message-text/read-message.ts";

import {
  AnswerSectionReader,
  mostNewCharacters,
  smallestSection,
  textToDrawNext,
  type AnswerSection,
} from "./answer-sections.ts";

const textOf = (sections: readonly AnswerSection[]) => sections.map(({ text }) => text).join("");
const nodesOf = (sections: readonly AnswerSection[]) => sections.flatMap(({ nodes }) => nodes);

const paragraph = (number: number) =>
  `Paragraph ${number} is about \`table_${number}\`, **which** has one row for each order.\nIts second line goes on.`;
const list = (number: number) =>
  `- \`first_${number}\` with a key\n- the second\n\n  and more of it\n\n- the third`;
const code = (number: number) =>
  `\`\`\`sql\nSELECT ${number};\n\n# not a heading\n- not a list\n\`\`\``;

/** Some blocks of each kind, short enough for the parser to read them as one text. */
const mixedText = Array.from({ length: 24 }, (_, number) =>
  [paragraph, list, code, (count: number) => `${count + 1}. counted\n${count + 2}. on`][
    number % 4
  ]!(number),
).join("\n\n");

const linesOfCode = (count: number) =>
  Array.from({ length: count }, (_, number) => `SELECT ${number} FROM orders;`).join("\n");

test("AI-03.4 what a section had already is the very same when more of it comes", () => {
  const start = `${paragraph(1)}\n\n${list(1)}\n\n${code(1)}`;
  const reader = new AnswerSectionReader();
  const [, earlierList, earlierCode] = nodesOf(reader.read(start));
  const longer = `${start}\n\nMore`;
  const nodes = nodesOf(reader.read(longer));
  expect(nodes).toEqual(readMessageWithoutLinks(longer));
  expect(nodes[1]).toBe(earlierList);
  expect(nodes[2]).toBe(earlierCode);

  // Another text at the same place is read as it is.
  const other = `${paragraph(1)}\n\n${list(2)}\n\n${code(1)}`;
  const otherNodes = nodesOf(reader.read(other));
  expect(otherNodes).toEqual(readMessageWithoutLinks(other));
  expect(otherNodes[1]).not.toBe(earlierList);
});

test("AI-03.4 a short text is one section", () => {
  const sections = new AnswerSectionReader().read(`${paragraph(1)}\n\n${code(1)}\n\n${list(1)}`);
  expect(sections).toHaveLength(1);
});

test("AI-03.4 a long text has sections that together are the same as the whole text", () => {
  const paragraphs = Array.from({ length: 12 }, (_, number) => paragraph(number)).join("\n\n");
  const text = `${mixedText}\n\n${paragraphs}`;
  expect(text.length).toBeGreaterThan(smallestSection);
  const sections = new AnswerSectionReader().read(text);
  expect(sections.length).toBeGreaterThan(1);
  expect(textOf(sections)).toBe(text);
  expect(nodesOf(sections)).toEqual(readMessageWithoutLinks(text));
});

test.each([1, 7, 1_000])(
  "AI-03.4 in pieces of %i characters it comes to the same sections, and those that are done stay",
  (pieceLength) => {
    const text = `${mixedText}\n\n\`\`\`sql\n${linesOfCode(200)}\n\`\`\`\n\n${mixedText}`;
    const reader = new AnswerSectionReader();
    let sections: readonly AnswerSection[] = [];
    for (let end = pieceLength; end < text.length + pieceLength; end += pieceLength) {
      const earlier = sections;
      sections = reader.read(text.slice(0, end));
      const doneCount = Math.max(0, earlier.length - 1);
      expect(sections.slice(0, doneCount).every((one, index) => one === earlier[index])).toBe(true);
    }
    expect(textOf(sections)).toBe(text);
    const readAtOnce = new AnswerSectionReader().read(text);
    expect(sections.map((section) => section.text)).toEqual(readAtOnce.map(({ text }) => text));
    expect(nodesOf(sections)).toEqual(nodesOf(readAtOnce));
  },
);

test("AI-03.4 a block of 1,000 lines of code stays code, also while it is written", () => {
  const written = `Here it is:\n\n\`\`\`sql\n${linesOfCode(1_000)}`;
  const reader = new AnswerSectionReader();
  const introduction = { type: "paragraph", children: [{ type: "text", text: "Here it is:" }] };
  const block = { type: "codeBlock", text: linesOfCode(1_000) };
  expect(nodesOf(reader.read(written))).toEqual([introduction, block]);
  expect(nodesOf(reader.read(`${written}\n`))).toEqual([introduction, block]);
  const after = { type: "paragraph", children: [{ type: "text", text: "That is all." }] };
  const ended = reader.read(`${written}\n\`\`\`\nThat is all.`);
  expect(nodesOf(ended)).toEqual([introduction, block, after]);
});

test("AI-03.4 a long list without an empty line has sections too, and keeps its numbers", () => {
  const items = Array.from(
    { length: 400 },
    (_, number) => `${number + 1}. the table \`t${number}\``,
  );
  const sections = new AnswerSectionReader().read(items.join("\n"));
  expect(sections.length).toBeGreaterThan(1);
  expect(Math.max(...sections.map(({ text }) => text.length))).toBeLessThan(smallestSection + 100);
  let nextNumber = 1;
  for (const node of nodesOf(sections)) {
    expect(node).toMatchObject({ type: "list", start: nextNumber });
    nextNumber += node.type === "list" ? node.items.length : 0;
  }
  expect(nextNumber).toBe(401);
});

test("AI-07.6 another text in its place is read from its beginning", () => {
  const reader = new AnswerSectionReader();
  reader.read(mixedText);
  const sections = reader.read("Another answer.");
  expect(textOf(sections)).toBe("Another answer.");
  expect(sections).toHaveLength(1);
});

test("AI-03.4 what comes at once is drawn in pieces, and none ends in the middle of a character", () => {
  const text = "a".repeat(mostNewCharacters - 1) + "\u{1F600}" + "b".repeat(mostNewCharacters);
  const drawnTexts = [""];
  while (drawnTexts.at(-1) !== text) {
    drawnTexts.push(textToDrawNext(drawnTexts.at(-1)!, text));
  }
  expect(drawnTexts.map(({ length }) => length)).toEqual([
    0,
    mostNewCharacters - 1,
    2 * mostNewCharacters - 1,
    text.length,
  ]);
  expect(drawnTexts.every((drawnText) => drawnText.isWellFormed())).toBe(true);
});

test("AI-07.6 another text in the place of the drawn one is there at once", () => {
  const text = "b".repeat(3 * mostNewCharacters);
  expect(textToDrawNext("aaa", text)).toBe(text);
});
