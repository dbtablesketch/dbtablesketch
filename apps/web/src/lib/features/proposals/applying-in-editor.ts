// What applying a proposal needs of the editor (PR-04.4, PR-04.8): over the live connection the change
// comes in by itself, and without one the diagram is saved whole first and loaded again after it.
import type { DiagramStorageController } from "#lib/features/diagrams/diagram-storage-controller.svelte.ts";
import type { StepNotes } from "#lib/features/diagrams/step-notes.ts";
import type { LiveSaving } from "#lib/features/live/live-saving.svelte.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { ApplyingEditor } from "./apply-proposal.ts";

export type EditorToApplyIn = {
  /** Null until it is loaded, and where it cannot be. */
  liveSaving: () => Pick<
    LiveSaving,
    "isInUse" | "whenConfirmed" | "expectOwn" | "expectNoLonger"
  > | null;
  controller: Pick<
    DiagramStorageController,
    "hasUnsavedChanges" | "recoveryDraft" | "reloadStoredVersion" | "status"
  >;
  /** Saves as before a version is tagged: null once saved, otherwise why not, in words. */
  saveDiagram: () => Promise<string | null>;
  /** Whether what was opened last is on the canvas. */
  isIndexLoaded: () => boolean;
  stepNotes: Pick<StepNotes, "add">;
  /** For a screen reader. */
  say: (text: string) => void;
};

const millisecondsBetweenLooks = 50;
/** How long the canvas may take to have the diagram, which may be a large one. */
const longestWaitForIndex = 10_000;

export function applyingInEditor({
  liveSaving,
  controller,
  saveDiagram,
  isIndexLoaded,
  stepNotes,
  say,
}: EditorToApplyIn): ApplyingEditor {
  const isLive = () => liveSaving()?.isInUse ?? false;

  async function whenIndexLoaded(): Promise<void> {
    const waitEnd = Date.now() + longestWaitForIndex;
    while (!isIndexLoaded() && Date.now() < waitEnd) {
      await new Promise((resolve) => setTimeout(resolve, millisecondsBetweenLooks));
    }
  }

  return {
    isLive,
    hasUnsavedChanges: () => controller.hasUnsavedChanges,
    save: async () => {
      // Saving and loading again would both drop what is offered there.
      if (controller.recoveryDraft !== null) {
        return editorMessages.saveToAccount.recoverFirst;
      }
      try {
        return await saveDiagram();
      } catch {
        // What saves is loaded when it is first needed.
        return editorMessages.versionHistory.storageProblems.offline;
      }
    },
    loadAgain: async () => {
      // Something may have changed the diagram after it was saved, which nobody agreed to lose.
      if (controller.hasUnsavedChanges || controller.recoveryDraft !== null) {
        return false;
      }
      await controller.reloadStoredVersion();
      if (controller.status !== "ready") {
        return false;
      }
      await whenIndexLoaded();
      return true;
    },
    whenStored: async () => (isLive() ? ((await liveSaving()?.whenConfirmed()) ?? false) : false),
    expectOwn: async (batchId, label, onCome) =>
      (await liveSaving()?.expectOwn(batchId, label, onCome)) ?? false,
    expectNoLonger: async (batchId) => liveSaving()?.expectNoLonger(batchId),
    noteStep: (undoStep, label, note) => {
      stepNotes.add(undoStep, note);
      say(label);
    },
  };
}
