// Texts made to be slow are read in time (DS-10.5). A `.timing.test.ts` file runs after every other
// test and alone (vite.config.ts), so the time it measures is its own.
import { expect, test } from "vitest";

import { isSlowToRead } from "./is-slow-to-read.ts";
import { readMessage } from "./read-message.ts";

const messageLength = 10_000;

function repeated(characters: string): string {
  return characters.repeat(messageLength / characters.length + 1).slice(0, messageLength);
}

/** Each line one level deeper than the last. */
function nestedLists(levels: number): string {
  return Array.from({ length: levels }, (_, level) => `${"  ".repeat(level)}- a\n`).join("");
}

/** The fewest milliseconds of a few runs: a pause of the runner is not the parser's time. */
function readingTime(text: string): number {
  const times = Array.from({ length: 5 }, () => {
    const started = performance.now();
    readMessage(text);
    return performance.now() - started;
  });
  return Math.min(...times);
}

test.each(
  ["[", "*", ">", "_", "`", "![", "*_", "*a", "1. ", "- ", "- a\n", ">\n\n", "[a](", "a <!--"].map(
    (characters) => [characters, repeated(characters)],
  ),
)("DS-10.5 10,000 characters of %j are read in time", (_characters, text) => {
  expect(readingTime(text)).toBeLessThan(50);
});

/** A piece as often as asked, each filled up so that all of them make a message as long as can be. */
function spread(piece: string, count: number): string {
  const pieceLength = Math.floor(messageLength / count);
  return piece.padEnd(pieceLength, "a").repeat(count);
}

// The slowest texts found, each about as long as the look before the parser still lets through. CI's
// runner is up to nine times slower than a laptop, where each takes less than 5 ms.
test.each([
  ["nested lists", nestedLists(36)],
  ["lines in nested lists", `${nestedLists(20)}${`${"  ".repeat(20)}a\n`.repeat(50)}`],
  ["a list of 250 lines", "- a\n".repeat(250)],
  ["lines after a deep quote", `${"> ".repeat(12)}a\n${"a\n".repeat(100)}`],
  ["pairs of marks", `${"*_".repeat(230)}${"a".repeat(9000)}`],
  ["marks beside underscores in words", spread("*a_", 390)],
  ["link titles that do not end", spread("[a](b (", 34)],
  ["comments that do not end", spread("a <!--", 38)],
])("DS-10.5 %s are read in time", (_kind, text) => {
  expect(isSlowToRead(text)).toBe(false);
  expect(readingTime(text)).toBeLessThan(50);
});

test.each([
  ["nested lists", nestedLists(98)],
  ["a list of 480 lines", "- a\n".repeat(480)],
  ["lines after a deep quote", `${"> ".repeat(12)}a\n${"a\n".repeat(960)}`],
  ["pairs of marks", `${"*_".repeat(490)}${"a".repeat(9000)}`],
  ["link titles that do not end", spread("[a](b (", 180)],
  ["comments that do not end", spread("a <!--", 98)],
])("DS-10.5 more %s than that show as typed", (_kind, text) => {
  expect(isSlowToRead(text)).toBe(true);
});

test("DS-10.5 a text the parser would be slow with shows as typed", () => {
  for (const characters of ["*_", "1. ", "[", ">"]) {
    const text = repeated(characters);
    expect(readMessage(text)).toEqual([{ type: "paragraph", children: [{ type: "text", text }] }]);
  }
});

test("DS-10.5 a long message as people write them is formatted", () => {
  const paragraph =
    "The **order_items** table keeps the price of the day, since `products.price` changes (see " +
    "[the price rules](https://shop.example/prices)). What is paid later is in *payments*.\n\n";
  const list = "- `product_id` is what was bought\n- `unit_price` is what it cost then\n\n";
  const codeBlock = `\`\`\`\n${"SELECT order_id, SUM(quantity * unit_price)\n".repeat(20)}\`\`\`\n\n`;
  const message = `${paragraph.repeat(8)}${list.repeat(5)}${codeBlock}${paragraph.repeat(4)}`;
  expect(message.length).toBeGreaterThan(3000);
  expect(isSlowToRead(message)).toBe(false);
  expect(readMessage(message).map(({ type }) => type)).toContain("codeBlock");
});
