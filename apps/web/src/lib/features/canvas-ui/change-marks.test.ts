// The marks of a review that follows the diagram: the same ones draw nothing again (PR-03.7).
import { expect, test } from "vitest";

import { areSameMarks, type ChangeMark, type ChangeMarks } from "./change-marks.ts";

const marksOf = (
  tables: [string, ChangeMark][],
  columns: [string, ChangeMark][] = [],
): ChangeMarks => ({
  table: new Map(tables),
  column: new Map(columns),
  relationship: new Map(),
  group: new Map(),
  note: new Map(),
});

test("PR-03.7 marks are the same when the same objects have them, in any order", () => {
  const marks = marksOf(
    [
      ["users", "changed"],
      ["orders", "added"],
    ],
    [["users.email", "changed"]],
  );
  const otherOrder = marksOf(
    [
      ["orders", "added"],
      ["users", "changed"],
    ],
    [["users.email", "changed"]],
  );
  expect(areSameMarks(marks, otherOrder)).toBe(true);
});

test("PR-03.6 another mark, another object or another kind is a difference", () => {
  const marks = marksOf([["users", "changed"]]);
  expect(areSameMarks(marks, marksOf([["users", "removed"]]))).toBe(false);
  expect(areSameMarks(marks, marksOf([["orders", "changed"]]))).toBe(false);
  expect(areSameMarks(marks, marksOf([]))).toBe(false);
  expect(areSameMarks(marks, marksOf([], [["users", "changed"]]))).toBe(false);
});
