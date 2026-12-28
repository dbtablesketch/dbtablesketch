// A place in a text that somebody changes, and back (RT-02.4).
import { ChangeSet } from "@codemirror/state";
import type { TextChange } from "@dbtablesketch/core-protocol";
import { expect, test } from "vitest";

import { placeAfter, placeBefore } from "./moved-code-place.ts";

const lineAbove: TextChange = { from: 0, to: 0, insert: "// one\n" };

test("RT-02.4 a place stays at its text when lines are added above it", () => {
  expect(placeAfter(20, [lineAbove], -1)).toBe(27);
  expect(placeBefore(27, [lineAbove])).toBe(20);
});

test("RT-02.4 a place goes in front of text put in at it, or behind it", () => {
  const typed = [{ from: 5, to: 5, insert: "abc" }];
  expect(placeAfter(5, typed, -1)).toBe(5);
  expect(placeAfter(5, typed, 1)).toBe(8);
  // Everything in the new text was typed at one place.
  expect([5, 6, 7, 8].map((position) => placeBefore(position, typed))).toEqual([5, 5, 5, 5]);
  expect(placeBefore(9, typed)).toBe(6);
});

test("RT-02.4 every place goes where CodeMirror puts it, for several changes at once", () => {
  const textLength = 40;
  const changes: TextChange[] = [
    { from: 2, to: 2, insert: "new" },
    { from: 6, to: 12, insert: "xy" },
    { from: 15, to: 20, insert: "" },
    { from: 30, to: 31, insert: "a longer text" },
  ];
  const changeSet = ChangeSet.of(changes, textLength);
  for (let position = 0; position <= textLength; position++) {
    for (const side of [-1, 1] as const) {
      expect(placeAfter(position, changes, side), `${position} at side ${side}`).toBe(
        changeSet.mapPos(position, side),
      );
    }
  }
  const undone = changeSet.invertedDesc;
  for (let position = 0; position <= changeSet.newLength; position++) {
    expect(placeBefore(position, changes), `${position} back`).toBe(undone.mapPos(position, -1));
  }
});
