// This person's cursor in the code for the others, and theirs here (RT-02.4), with an editor, a core
// and CodeMirror's marks played by the test.
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type { LiveBatchMessage, LiveCodeEdits, TextChange } from "@dbtablesketch/core-protocol";
import { expect, test, vi } from "vitest";

import { batchAt, fakeTimer } from "#lib/features/live/live-session-steps.ts";

import type { CodeCursorChanges } from "./code-cursors.ts";
import { CodePresence } from "./code-presence.ts";
import { tabOf } from "./person-tab-steps.ts";
import { listOtherCodeSelections, listPresentPeople } from "./present-people-list.ts";

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function saraAt(place: number, revision: number) {
  const code = { code_selection: { from: place, to: place }, code_revision: revision };
  const tabs = [tabOf("sara-1", "sara", code)];
  return listOtherCodeSelections(tabs, listPresentPeople(tabs, "own"));
}

async function editorWith(changes: TextChange[] | null = []) {
  const main = { from: 0, to: 0 };
  const view = { hasFocus: true, state: { selection: { main } } } as unknown as EditorView;
  const edits: LiveCodeEdits = { revision: 4, text_revision: 1, changes };
  const sync = {
    textRevision: 1 as number | null,
    placeInCore: (position: number) => position,
    placeFromCore: (position: number) => position,
  };
  const shown: CodeCursorChanges[] = [];
  const noteChange = vi.fn();
  const readCodeEdits = vi.fn(async () => ({ ...edits }));
  const switches = { areOtherCursorsShown: true };
  let tellUpdate: (update: ViewUpdate) => void = () => {};
  const timers = fakeTimer();
  const code = new CodePresence({
    sync,
    readCodeEdits,
    noteChange,
    timers,
    areOtherCursorsShown: () => switches.areOtherCursorsShown,
    loadCursors: async () =>
      ({
        followCodeEditor: (_view: EditorView, onUpdate: typeof tellUpdate) => {
          tellUpdate = onUpdate;
          return () => {};
        },
        changeCodeCursors: (_view: EditorView, change: CodeCursorChanges) => shown.push(change),
      }) as unknown as typeof import("./code-cursors.ts"),
  });
  const detach = code.attach(view);
  await settle();
  const moveCursor = async (from: number, to = from) => {
    Object.assign(main, { from, to });
    tellUpdate({ view, selectionSet: true } as ViewUpdate);
    await settle();
  };
  const placedCursors = () => shown.flatMap(({ placed }) => placed ?? []);
  return {
    code,
    main,
    detach,
    edits,
    sync,
    shown,
    placedCursors,
    noteChange,
    readCodeEdits,
    switches,
    timers,
    moveCursor,
  };
}

const batchWith = (codeChanges: TextChange[] | null): LiveBatchMessage => ({
  ...batchAt(5, "batch-5"),
  code_changes: codeChanges,
});

test("RT-02.4 the cursor is told in the server's text, without what only this editor has", async () => {
  const { code, moveCursor } = await editorWith([{ from: 2, to: 2, insert: "12345" }]);
  code.takeOthers([], true);
  await moveCursor(12);
  expect(code.ownPosition).toEqual({ code_selection: { from: 7, to: 7 }, code_revision: 4 });
  // In the typed text it is where that was typed.
  await moveCursor(4, 12);
  expect(code.ownPosition.code_selection).toEqual({ from: 2, to: 7 });
});

test("RT-02.4 the core is asked once for one text, and never while nobody else is here", async () => {
  const { code, moveCursor, readCodeEdits } = await editorWith();
  await moveCursor(3);
  expect(readCodeEdits).not.toHaveBeenCalled();
  code.takeOthers([], true);
  await settle();
  await moveCursor(4);
  await moveCursor(5);
  expect(readCodeEdits).toHaveBeenCalledOnce();
});

test("RT-02.4 what the others can move along is not told again, and what they cannot is", async () => {
  const { code, edits, main, moveCursor, noteChange } = await editorWith();
  code.takeOthers([], true);
  await moveCursor(10);
  noteChange.mockClear();
  // Text above has moved the cursor in this editor too when the batch is told.
  edits.revision = 5;
  Object.assign(main, { from: 13, to: 13 });
  code.takeBatch(batchWith([{ from: 0, to: 0, insert: "123" }]), false);
  await settle();
  expect(code.ownPosition).toEqual({ code_selection: { from: 13, to: 13 }, code_revision: 5 });
  expect(noteChange).not.toHaveBeenCalled();

  edits.revision = 6;
  code.takeBatch({ ...batchWith(null), revision: 6 }, false);
  await settle();
  expect(noteChange).toHaveBeenCalledOnce();
  expect(code.ownPosition.code_revision).toBe(6);
});

test("RT-02.4 the others' cursors are placed in the text here", async () => {
  const { code, placedCursors } = await editorWith([{ from: 2, to: 2, insert: "12345" }]);
  code.takeOthers(saraAt(7, 4), true);
  await settle();
  expect(placedCursors()).toMatchObject([{ connectionId: "sara-1", from: 12, to: 12 }]);
});

test("RT-02.4 nobody is placed while the text is on its way, and then they are", async () => {
  const { code, sync, placedCursors, timers } = await editorWith();
  sync.textRevision = 0;
  code.takeOthers(saraAt(7, 4), true);
  await settle();
  expect(placedCursors()).toEqual([]);
  sync.textRevision = 1;
  timers.advance(timers.nextDelay ?? 0);
  await settle();
  expect(placedCursors()).toHaveLength(1);
});

test("RT-02.9 without other cursors nobody is shown, and they come back with the switch", async () => {
  const { code, placedCursors, shown, switches } = await editorWith();
  switches.areOtherCursorsShown = false;
  code.takeOthers(saraAt(7, 4), true);
  await settle();
  expect(placedCursors()).toEqual([]);
  switches.areOtherCursorsShown = true;
  code.showOthersAnew();
  await settle();
  expect(placedCursors()).toHaveLength(1);
  switches.areOtherCursorsShown = false;
  code.showOthersAnew();
  await settle();
  expect(shown.at(-1)).toEqual({ removedIds: "all" });
});

test("RT-02.8 who is gone is taken away, and closing the code tells the others", async () => {
  const { code, detach, moveCursor, noteChange, shown } = await editorWith();
  code.takeOthers(saraAt(7, 4), true);
  await moveCursor(3);
  code.takeOthers([], true);
  expect(shown.at(-1)).toEqual({ removedIds: ["sara-1"] });
  noteChange.mockClear();
  detach();
  expect(code.ownPosition).toEqual({ code_selection: null, code_revision: null });
  expect(noteChange).toHaveBeenCalledOnce();
});

test("RT-02.4 an answer from before a batch is not kept for the text behind it", async () => {
  const { code, edits, moveCursor } = await editorWith();
  code.takeOthers([], true);
  // The core is asked, and the batch is told before its answer.
  code.takeBatch(batchWith([]), false);
  edits.revision = 5;
  await settle();
  await moveCursor(8);
  expect(code.ownPosition).toEqual({ code_selection: { from: 8, to: 8 }, code_revision: 5 });
});
