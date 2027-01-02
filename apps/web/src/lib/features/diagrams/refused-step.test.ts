// The notices of an undo that somebody else's change stops. Nobody else is in the editor yet, so
// the core's answers are made here.
import { describe, expect, test } from "vitest";

import { CoreRequestError } from "#lib/core";

import { describeNotRestored, describeRefusedStep } from "./refused-step.ts";

const nameOfUser = (userId: string) => (userId === "user-omar" ? "Omar" : null);

function conflict(details: Record<string, unknown>): CoreRequestError {
  return new CoreRequestError("conflict", "Somebody else has changed this since", "undo", details);
}

describe("the notice of a refused step", () => {
  test("RT-05.2 a step of which nothing is left names who changed it", () => {
    const error = conflict({ id: "users", user_id: "user-omar" });
    expect(describeRefusedStep("undo", error, { nameOfUser })).toBe(
      "Nothing to undo: Omar has changed this since.",
    );
    expect(describeRefusedStep("redo", error, { nameOfUser })).toBe(
      "Nothing to redo: Omar has changed this since.",
    );
  });

  test("RT-05.3 an added object that stays is named by its kind", () => {
    for (const kind of ["table", "column", "group"]) {
      const error = conflict({ id: "added", kind, user_id: "user-omar" });
      expect(describeRefusedStep("undo", error, { nameOfUser })).toBe(
        `Omar has changed this ${kind} since. Delete it if you do not want it.`,
      );
    }
  });

  test("RT-05.5 an import or a dialect change stays whole, also when an added table stays", () => {
    const error = conflict({ id: "tags", kind: "table", user_id: "user-omar", whole: "step" });
    expect(describeRefusedStep("undo", error, { nameOfUser })).toBe(
      "Cannot undo this step: Omar has changed part of it since.",
    );
  });

  test("RT-05.5 a restore that stays names the version tagged before it", () => {
    const error = conflict({ id: "diagram", user_id: "user-omar", whole: "diagram" });
    expect(describeRefusedStep("undo", error, { nameOfUser })).toBe(
      "Cannot undo the restore: Omar has changed the diagram since.",
    );
    const versionBefore = "Before restoring First draft";
    expect(describeRefusedStep("undo", error, { nameOfUser, versionBefore })).toBe(
      'Cannot undo the restore: Omar has changed the diagram since. The diagram before it is the version "Before restoring First draft".',
    );
  });

  test("PR-04.4 an applied proposal that stays names the version tagged before it", () => {
    const error = conflict({ id: "users", user_id: "user-omar", whole: "step" });
    const versionBefore = "Before applying: Add tags";
    expect(describeRefusedStep("undo", error, { nameOfUser, versionBefore })).toBe(
      'Cannot undo this step: Omar has changed part of it since. The diagram before it is the version "Before applying: Add tags".',
    );
  });

  test("RT-05.2 without a name it is someone", () => {
    const changed = conflict({ id: "users", user_id: "user-gone" });
    expect(describeRefusedStep("undo", changed, { nameOfUser })).toBe(
      "Nothing to undo: someone has changed this since.",
    );
    expect(describeRefusedStep("undo", conflict({ id: "users", kind: "table" }))).toBe(
      "Someone has changed this table since. Delete it if you do not want it.",
    );
  });

  test("any other error is not a refusal", () => {
    const error = new CoreRequestError("invalid_request", "Nothing to undo", "undo");
    expect(describeRefusedStep("undo", error)).toBeNull();
    expect(describeRefusedStep("undo", new Error("conflict"))).toBeNull();
  });
});

test("RT-05.4 the relationships that did not come back are counted, with the names they had", () => {
  expect(describeNotRestored([])).toBeUndefined();
  expect(describeNotRestored([{ id: "first", name: null }])).toBe(
    "1 relationship did not come back: a table or a column is gone.",
  );
  const relationships = [
    { id: "first", name: null },
    { id: "second", name: "posts_author" },
  ];
  expect(describeNotRestored(relationships)).toBe(
    "2 relationships did not come back (posts_author): a table or a column is gone.",
  );
});
