// The editor's side of applying a proposal without a live connection (PR-04.8).
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { RecoveryDraft } from "#lib/storage/recovery-drafts.ts";

import { applyingInEditor, type EditorToApplyIn } from "./applying-in-editor.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function startEditor() {
  const controller = {
    hasUnsavedChanges: false,
    recoveryDraft: null as RecoveryDraft | null,
    status: "ready" as EditorToApplyIn["controller"]["status"],
    reloadStoredVersion: vi.fn(() => Promise.resolve()),
  };
  const index = { isLoaded: true };
  const saveDiagram = vi.fn<EditorToApplyIn["saveDiagram"]>(() => Promise.resolve(null));
  const editor = applyingInEditor({
    liveSaving: () => null,
    controller,
    saveDiagram,
    isIndexLoaded: () => index.isLoaded,
    stepNotes: { add: vi.fn() },
    say: vi.fn(),
  });
  return { controller, index, saveDiagram, editor };
}

const draft: RecoveryDraft = {
  diagramId: "shop",
  bytes: new ArrayBuffer(0),
  writtenAt: "2026-12-30T12:00:00Z",
};

test("PR-04.8 without a live connection nothing is expected to come in", async () => {
  const { editor } = startEditor();
  expect(editor.isLive()).toBe(false);
  expect(await editor.whenStored()).toBe(false);
  expect(await editor.expectOwn("batch", "Apply", () => {})).toBe(false);
});

test("PR-04.8 a save says why it did not work, also when it could not be loaded", async () => {
  const { editor, saveDiagram } = startEditor();
  expect(await editor.save()).toBeNull();
  saveDiagram.mockResolvedValueOnce("It was saved somewhere else.");
  expect(await editor.save()).toBe("It was saved somewhere else.");
  saveDiagram.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  expect(await editor.save()).toBe(
    "Could not reach the server. Try again when the connection is back.",
  );
});

test("PR-04.8 changes that are offered from an earlier visit are not lost to it", async () => {
  const { controller, editor, saveDiagram } = startEditor();
  controller.recoveryDraft = draft;
  expect(await editor.save()).toBe(
    "Restore or discard the unsaved changes from your last visit first.",
  );
  expect(await editor.loadAgain()).toBe(false);
  expect(saveDiagram).not.toHaveBeenCalled();
  expect(controller.reloadStoredVersion).not.toHaveBeenCalled();
});

test("PR-04.8 the diagram is loaded again once nothing is unsaved, until it is on the canvas", async () => {
  const { controller, index, editor } = startEditor();
  controller.hasUnsavedChanges = true;
  expect(await editor.loadAgain()).toBe(false);
  expect(controller.reloadStoredVersion).not.toHaveBeenCalled();

  controller.hasUnsavedChanges = false;
  index.isLoaded = false;
  const isShown = vi.fn();
  void editor.loadAgain().then(isShown);
  await vi.advanceTimersByTimeAsync(200);
  expect(controller.reloadStoredVersion).toHaveBeenCalledOnce();
  expect(isShown).not.toHaveBeenCalled();
  index.isLoaded = true;
  await vi.advanceTimersByTimeAsync(100);
  expect(isShown).toHaveBeenCalledExactlyOnceWith(true);

  controller.status = "failed";
  expect(await editor.loadAgain()).toBe(false);
});
