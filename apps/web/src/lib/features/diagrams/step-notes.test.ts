// The notes of undo steps by their number (PR-04.4).
import { expect, test } from "vitest";

import { StepNotes } from "./step-notes.ts";

test("PR-04.4 a note is of its step alone, and of no step of another document", () => {
  let documentNumber = 1;
  const notes = new StepNotes(() => documentNumber);
  const note = {
    versionBefore: "Before applying: Add tags",
    offerAfterUndo: { label: "Reopen proposal", run: () => {} },
  };
  notes.add(4, note);
  expect(notes.of(4)).toMatchObject(note);
  expect(notes.of(3)).toBeUndefined();
  expect(notes.of(null)).toBeUndefined();
  // A core that starts again counts from the beginning.
  documentNumber = 2;
  expect(notes.of(4)).toBeUndefined();
});
