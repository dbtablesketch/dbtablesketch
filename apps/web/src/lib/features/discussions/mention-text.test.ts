// Mentions between the field and the stored text (DS-09.1): what was chosen is known by its place.
import { describe, expect, test } from "vitest";

import {
  beginningOfMessage,
  editedField,
  emptyFieldText,
  fieldTextOf,
  isSameFieldText,
  joinedFieldTexts,
  storedTextOf,
  withMention,
  withoutCutMention,
  type FieldText,
} from "./mention-text.ts";

const ada = { id: "ada", name: "Ada Admin" };
const omar = { id: "omar", name: "Omar" };
/** Another person with the same name. */
const otherOmar = { id: "omar-2", name: "Omar" };
const oddName = { id: "odd", name: "@*[x]{y}" };
const people = [ada, omar, otherOmar, oddName];

const fieldWith = (storedText: string): FieldText => fieldTextOf(storedText, people);

describe("between the field and the stored text", () => {
  test.each([
    ["", ""],
    ["No mention, a@b.example and @Omar", "No mention, a@b.example and @Omar"],
    ["@{omar}", "@Omar"],
    ["Ask @{ada}, @{omar}@{omar-2}.", "Ask @Ada Admin, @Omar@Omar."],
    ["**@{odd}** `@{odd}`", "**@@*[x]{y}** `@@*[x]{y}`"],
    ["@{deleted} knew", "@Deleted account knew"],
    ["An id of nobody: @{nobody}", "An id of nobody: @{nobody}"],
  ])("DS-09.1 %j shows as %j and is stored as it was", (storedText, shownText) => {
    const field = fieldWith(storedText);
    expect(field.text).toBe(shownText);
    expect(storedTextOf(field)).toBe(storedText);
  });

  test("DS-09.1 line breaks are the field's own", () => {
    expect(fieldWith("a\r\n@{omar}\rb")).toEqual(fieldWith("a\n@{omar}\nb"));
  });
});

describe("editing", () => {
  /** The stored text after an edit; the cursor is where the edit ended. */
  function storedAfter(before: string, text: string, cursor: number | null): string {
    return storedTextOf(editedField(fieldWith(before), text, cursor));
  }

  test.each([
    ["before it", "Ask @{omar} now", "Please ask @Omar now", 7, "Please ask @{omar} now"],
    ["right before it", "@{omar}", "x@Omar", 1, "x@{omar}"],
    ["right after it", "@{omar}", "@Omar's", 7, "@{omar}'s"],
    ["after it", "@{omar} now", "@Omar now!", 10, "@{omar} now!"],
    ["between two", "@{omar} @{ada}", "@Omar and @Ada Admin", 9, "@{omar} and @{ada}"],
    ["in it", "@{omar} and @{ada}", "@Omxar and @Ada Admin", 4, "@Omxar and @{ada}"],
    ["its last letter", "@{omar} and @{ada}", "@Oma and @Ada Admin", 4, "@Oma and @{ada}"],
    ["everything", "@{omar} and @{ada}", "Hello", 5, "Hello"],
  ])("DS-09.1 %s", (_where, before, text, cursor, expected) => {
    expect(storedAfter(before, text, cursor)).toBe(expected);
    // Without the cursor, as when a text is set.
    expect(storedAfter(before, text, null)).toBe(expected);
  });

  test("DS-09.1 the cursor tells which of two equal names was taken out", () => {
    expect(storedAfter("@{omar}@{omar-2}", "@Omar", 0)).toBe("@{omar-2}");
    expect(storedAfter("@{omar}@{omar-2}", "@Omar", 5)).toBe("@{omar}");
  });

  test("DS-09.1 a name typed again by hand mentions nobody", () => {
    const shorter = editedField(fieldWith("@{omar}"), "@Oma", 4);
    expect(storedTextOf(editedField(shorter, "@Omar", 5))).toBe("@Omar");
  });

  test("DS-09.1 somebody is mentioned only where their name stands", () => {
    const typed: FieldText = { text: "@Omar and @Omar", mentions: [] };
    const second = withMention(typed, 10, otherOmar);
    expect(storedTextOf(second)).toBe("@Omar and @{omar-2}");
    expect(storedTextOf(withMention(second, 0, omar))).toBe("@{omar} and @{omar-2}");
    expect(withMention(typed, 1, omar)).toEqual(typed);
  });

  test("DS-09.1 two texts are joined with their mentions, and equal names are not the same text", () => {
    const joined = joinedFieldTexts(fieldWith("Ask @{omar}"), fieldWith("and @{ada}"));
    expect(storedTextOf(joined)).toBe("Ask @{omar}\n\nand @{ada}");
    expect(isSameFieldText(fieldWith("@{omar}"), fieldWith("@{omar-2}"))).toBe(false);
    expect(isSameFieldText(fieldWith("@{omar}"), fieldWith("@{omar}"))).toBe(true);
    expect(isSameFieldText(emptyFieldText, fieldWith(""))).toBe(true);
  });
});

test("DS-09.1 the beginning of a message has no part of a mention, and only the people in it", () => {
  const accountId = "0193b8a0-0000-7000-8000-000000000001";
  const person = { id: accountId, name: "Omar" };
  const mention = `@{${accountId}}`;
  const mentions = [person, ada];
  const whole = `${"a".repeat(300 - mention.length)}${mention}`;
  expect(beginningOfMessage({ text: `${whole} and @{ada}`, mentions })).toEqual({
    firstMessageBeginning: whole,
    firstMessageMentions: [person],
  });
  for (const keptLength of [1, 2, 20, mention.length - 1]) {
    const words = "a".repeat(300 - keptLength);
    expect(beginningOfMessage({ text: `${words}${mention}`, mentions })).toEqual({
      firstMessageBeginning: words,
      firstMessageMentions: [],
    });
  }
  expect(beginningOfMessage({ text: null, mentions: [] }).firstMessageBeginning).toBeNull();
  // A short text was not cut.
  expect(beginningOfMessage({ text: "a@", mentions: [] }).firstMessageBeginning).toBe("a@");
  expect(withoutCutMention("Ask @Ada")).toBe("Ask @Ada");
});
