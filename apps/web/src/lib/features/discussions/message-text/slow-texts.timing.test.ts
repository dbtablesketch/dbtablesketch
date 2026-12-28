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

// The slowest texts found that the look before the parser still lets through.
test.each([
  ["nested lists", nestedLists(98)],
  ["a list of 480 lines", "- a\n".repeat(480)],
  ["lines after a deep quote", `${"> ".repeat(12)}a\n${"a\n".repeat(960)}`],
  ["pairs of marks", `${"*_".repeat(490)}${"a".repeat(9000)}`],
  ["link titles that do not end", `[a](b (${"a".repeat(40)}`.repeat(180)],
  ["comments that do not end", `a <!--${"a".repeat(90)}`.repeat(98)],
])("DS-10.5 %s are read in time", (_kind, text) => {
  expect(isSlowToRead(text)).toBe(false);
  expect(readingTime(text)).toBeLessThan(50);
});

test("DS-10.5 a text the parser would be slow with shows as typed", () => {
  for (const characters of ["*_", "1. ", "[", ">"]) {
    const text = repeated(characters);
    expect(readMessage(text)).toEqual([{ type: "paragraph", children: [{ type: "text", text }] }]);
  }
});

test("DS-10.5 a long message as people write them is formatted", () => {
  const message = "- the **order_items** table has `product_id` and [a link](https://a.example)\n";
  expect(isSlowToRead(message.repeat(60))).toBe(false);
});
