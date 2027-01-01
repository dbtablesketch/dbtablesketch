// File > Lock diagram and what a lock leaves of saving (DM-12.1, DM-12.3), over a controller and a
// session that answer what each test decides.
import { beforeEach, describe, expect, test, vi } from "vitest";

import { CoreRequestError } from "#lib/core";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { createDiagramCommands } from "./create-diagram-commands.ts";
import type { DiagramStorageController, SaveResult } from "./diagram-storage-controller.svelte.ts";

const { toast, showRefusedStepMessage } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }),
  showRefusedStepMessage: vi.fn(),
}));
vi.mock("@dbtablesketch/ui/components/ui/sonner/index.js", () => ({ toast }));
vi.mock("#lib/features/canvas-ui/undo-message.ts", () => ({
  showRefusedStepMessage,
  showUndoMessage: vi.fn(),
}));
// It needs the app's router, which Vitest does not have.
vi.mock("./open-file-command.ts", () => ({ openFileInEditor: vi.fn() }));

beforeEach(() => vi.clearAllMocks());

type SetUp = {
  isLocked?: boolean;
  isSavingKept?: boolean;
  hasUnsavedChanges?: boolean;
  savePlace?: string | null;
  downloadFileName?: string | null;
  saved?: SaveResult;
  /** Why what changed elsewhere could not be taken in. */
  refused?: SaveResult;
};

function setUp(options: SetUp = {}) {
  const steps: string[] = [];
  const apply = vi.fn(async () => void steps.push("apply"));
  const undo = vi.fn(async () => []);
  const save = vi.fn(async (): Promise<SaveResult> => {
    steps.push("save");
    return options.saved ?? { ok: true, fileProblem: null };
  });
  const openSaveAs = vi.fn();
  const controller = {
    status: "ready",
    save,
    mergeBeforeLock: async () => ({ refused: options.refused ?? null, merged: null }),
    linkedFile: null,
    endedAccess: null,
    storageProblemReason: null,
    downloadFileName: options.downloadFileName ?? null,
    hasUnsavedChanges: options.hasUnsavedChanges ?? false,
    savePlace: options.savePlace === undefined ? "browser" : options.savePlace,
  } as unknown as DiagramStorageController;
  const session = {
    apply,
    undo,
    whenEditsSettle: async () => undefined,
    history: { undoLabel: "Add a table", redoLabel: null, undoStep: 1, redoStep: null },
  } as unknown as CoreSession;
  const commands = createDiagramCommands({
    controller,
    session,
    openSaveAs,
    isReadOnly: () => options.isLocked ?? false,
    isSavingKept: () => options.isSavingKept ?? true,
  } as unknown as Parameters<typeof createDiagramCommands>[0]);
  return { commands, steps, apply, save, undo, openSaveAs };
}

const lockLabels = editorMessages.diagramLock;

describe("Lock diagram", () => {
  test("DM-12.1 locks with one operation, then saves, and says nothing more", async () => {
    const { commands, steps, apply } = setUp({ hasUnsavedChanges: true });
    await commands.setDiagramLocked(true);
    expect(apply).toHaveBeenCalledWith(lockLabels.announced.locked, [
      { op: "diagram.lock", locked: true },
    ]);
    expect(steps).toEqual(["apply", "save"]);
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  test("DM-12.1 unlocks a locked diagram and saves the same way", async () => {
    const { commands, steps, apply } = setUp({ isLocked: true });
    await commands.setDiagramLocked(false);
    expect(apply).toHaveBeenCalledWith(lockLabels.announced.unlocked, [
      { op: "diagram.lock", locked: false },
    ]);
    expect(steps).toEqual(["apply", "save"]);
  });

  test("DM-12.1 a diagram never saved asks where to save, and a downloaded file is named", async () => {
    const neverSaved = setUp({ saved: { ok: false, reason: "never_saved" } });
    await neverSaved.commands.setDiagramLocked(true);
    expect(neverSaved.openSaveAs).toHaveBeenCalledOnce();

    await setUp({ downloadFileName: "shop.dbts.json" }).commands.setDiagramLocked(true);
    expect(toast.success).toHaveBeenCalledOnce();
  });

  test("DM-12.1 a save that failed is told", async () => {
    const { commands } = setUp({ saved: { ok: false, reason: "storage", problem: "full" } });
    await commands.setDiagramLocked(true);
    expect(toast.error).toHaveBeenCalledOnce();
  });

  test("DM-12.1 a lock that the core refused is told and saves nothing", async () => {
    const { commands, apply, save } = setUp();
    apply.mockRejectedValueOnce(new Error("The core stopped."));
    await commands.setDiagramLocked(true);
    expect(toast.error).toHaveBeenCalledWith(lockLabels.notLocked, {
      description: "The core stopped.",
    });
    expect(save).not.toHaveBeenCalled();
  });

  test("PG-19.8 with Cancel in the question about changes made elsewhere nothing is locked or saved", async () => {
    const { commands, steps } = setUp({
      refused: { ok: false, reason: "file_changed", fileName: "blog.dbts.json" },
    });
    await commands.setDiagramLocked(true);
    expect(steps).toEqual([]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  test("DM-12.3 does nothing where the diagram cannot be saved, such as beside another tab", async () => {
    const { commands, apply } = setUp({ isLocked: true, isSavingKept: false });
    await commands.setDiagramLocked(false);
    expect(apply).not.toHaveBeenCalled();
  });
});

describe("saving a locked diagram", () => {
  test("DM-12.3 Save works while something is not saved; what keeps the diagram always does", () => {
    const { commands: saved } = setUp({ isLocked: true });
    expect([saved.canSave(), saved.canKeep()]).toEqual([false, true]);
    const { commands: unsaved } = setUp({ isLocked: true, hasUnsavedChanges: true });
    expect([unsaved.canSave(), unsaved.canKeep()]).toEqual([true, true]);
    const { commands: neverSaved } = setUp({ isLocked: true, savePlace: null });
    expect(neverSaved.canSave()).toBe(true);
    const { commands: elsewhere } = setUp({
      isLocked: true,
      isSavingKept: false,
      hasUnsavedChanges: true,
    });
    expect([elsewhere.canSave(), elsewhere.canKeep()]).toEqual([false, false]);
  });

  test("DM-12.2 an undo asked for while the lock was on its way says that it is locked", async () => {
    const { commands, undo } = setUp();
    undo.mockRejectedValueOnce(new CoreRequestError("locked", "This diagram is locked.", "undo"));
    await commands.history?.undo();
    expect(showRefusedStepMessage).toHaveBeenCalledWith("This diagram is locked.");
  });
});
