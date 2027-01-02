// Undo and redo of the editor with a core that keeps a step in place, as it does once somebody else
// changed what the step did. Nobody else is in the editor yet, so the session is played here.
import { beforeEach, expect, test, vi } from "vitest";

// Opening a file goes to its page with SvelteKit's navigation, which the unit test build lacks.
vi.mock("./open-file-command.ts", () => ({ openFileInEditor: vi.fn() }));
vi.mock("#lib/features/canvas-ui/undo-message.ts", () => ({
  showUndoMessage: vi.fn(),
  showRefusedStepMessage: vi.fn(),
}));

import { CoreRequestError } from "#lib/core";
import { showRefusedStepMessage, showUndoMessage } from "#lib/features/canvas-ui/undo-message.ts";

import { createDiagramCommands } from "./create-diagram-commands.ts";
import { StepNotes } from "./step-notes.ts";

type CommandOptions = Parameters<typeof createDiagramCommands>[0];

function historyWith(turn: () => Promise<unknown>, stepNotes?: StepNotes) {
  const session = {
    whenEditsSettle: async () => {},
    history: {
      canUndo: true,
      canRedo: true,
      undoLabel: "Add table",
      redoLabel: "Add table",
      undoStep: 7,
      redoStep: 8,
    },
    undo: turn,
    redo: turn,
  };
  const options = {
    controller: null,
    session,
    isReadOnly: () => false,
    stepNotes,
    nameOfUser: (userId: string) => (userId === "user-omar" ? "Omar" : null),
  };
  return createDiagramCommands(options as unknown as CommandOptions).history!;
}

beforeEach(() => {
  vi.clearAllMocks();
});

test("RT-05.3 a refused undo says why and does not say that it was done", async () => {
  const details = { id: "tags", kind: "table", user_id: "user-omar" };
  const history = historyWith(() =>
    Promise.reject(new CoreRequestError("conflict", "Changed since", "undo", details)),
  );
  await history.undo();
  expect(showRefusedStepMessage).toHaveBeenCalledExactlyOnceWith(
    "Omar has changed this table since. Delete it if you do not want it.",
  );
  expect(showUndoMessage).not.toHaveBeenCalled();
});

test("RT-05.2 a refused redo says so too", async () => {
  const history = historyWith(() =>
    Promise.reject(new CoreRequestError("conflict", "Changed since", "redo", { id: "tags" })),
  );
  await history.redo();
  expect(showRefusedStepMessage).toHaveBeenCalledExactlyOnceWith(
    "Nothing to redo: someone has changed this since.",
  );
});

test("RT-05.4 an undo tells how many relationships did not come back", async () => {
  const history = historyWith(() => Promise.resolve([{ id: "author", name: null }]));
  await history.undo();
  expect(showUndoMessage).toHaveBeenCalledExactlyOnceWith(
    "undo",
    "Add table",
    expect.any(Function),
    { description: "1 relationship did not come back: a table or a column is gone." },
  );
});

test("another failure of an undo is not hidden", async () => {
  const history = historyWith(() =>
    Promise.reject(new CoreRequestError("internal", "The core stopped", "undo")),
  );
  await expect(history.undo()).rejects.toThrow("The core stopped");
  expect(showRefusedStepMessage).not.toHaveBeenCalled();
});

test("PR-04.4 the undo of an applied proposal offers to reopen it, and a refused one names the version", async () => {
  const stepNotes = new StepNotes(() => 1);
  const offerAfterUndo = { label: "Reopen proposal", run: () => {} };
  stepNotes.add(7, { versionBefore: "Before applying: Add tags", offerAfterUndo });
  const history = historyWith(() => Promise.resolve([]), stepNotes);
  await history.undo();
  expect(showUndoMessage).toHaveBeenLastCalledWith("undo", "Add table", expect.any(Function), {
    offer: offerAfterUndo,
  });
  await history.redo();
  expect(showUndoMessage).toHaveBeenLastCalledWith("redo", "Add table", expect.any(Function), {});

  const details = { id: "users", user_id: "user-omar", whole: "step" };
  const refused = historyWith(
    () => Promise.reject(new CoreRequestError("conflict", "Changed since", "undo", details)),
    stepNotes,
  );
  await refused.undo();
  expect(showRefusedStepMessage).toHaveBeenCalledExactlyOnceWith(
    'Cannot undo this step: Omar has changed part of it since. The diagram before it is the version "Before applying: Add tags".',
  );
});
