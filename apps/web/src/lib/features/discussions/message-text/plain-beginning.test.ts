import { expect, test } from "vitest";

import { plainBeginning } from "./plain-beginning.ts";

test("DS-10.1 the beginning is one line without the marks", () => {
  expect(
    plainBeginning("  Is **this** `order_id`\nright?\n\n> yes\n\n- a\n- [b](https://a.example)"),
  ).toBe("Is this order_id right? yes a b");
});

test("DS-10.1 what shows as typed is typed here too", () => {
  expect(plainBeginning("<b>a</b>")).toBe("<b>a</b>");
});

test("DS-10.1 a long text is cut at a character, never inside one", () => {
  const family = "\u{1F469}\u200D\u{1F469}\u200D\u{1F467}";
  expect(plainBeginning(family.repeat(3), [], 2)).toBe(`${family.repeat(2)}…`);
  expect(plainBeginning(family.repeat(2), [], 2)).toBe(family.repeat(2));
  expect(plainBeginning("one two", [], 4)).toBe("one…");
});

test("DS-10.1 a text longer than what is read says that it goes on", () => {
  expect(plainBeginning(`a${" ".repeat(2000)}b`)).toBe("a…");
});

test("DS-09.1 the beginning has names, and no part of a mention", () => {
  const omar = { id: "0193b8a0-0000-7000-8000-000000000001", name: "Omar" };
  expect(plainBeginning(`Ask **@{${omar.id}}** or @{deleted}`, [omar])).toBe(
    "Ask @Omar or @Deleted account",
  );
  expect(plainBeginning(`a${" ".repeat(990)}@{${omar.id}}`, [omar])).toBe("a…");
});
