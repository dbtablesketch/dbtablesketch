// What the guided tour opens in the design preview's editor for a step (NV-10.4), and how it was before.
// The preview remembers no layout while it shows the tour (preview-editor.svelte).
import type { TourStage } from "#lib/features/guided-tour/tour-stage.ts";
import type { TourView } from "#lib/features/guided-tour/tour-steps.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";

/** Below these widths the left and the right panel lie over the canvas (left-panel, right-panel). */
const leftPanelRoom = "(min-width: 768px)";
const rightPanelRoom = "(min-width: 1024px)";

/** `tableIdToInspect` is selected while the Inspector is shown. */
export function createPreviewTourStage(
  editor: EditorPreviewState,
  tableIdToInspect: () => string | undefined,
): TourStage {
  let restoreEditor: (() => void) | null = null;

  function keepEditor() {
    const { view, leftPanelTab, isLeftPanelOpen, rightPanelTab, isRightPanelOpen } = editor;
    const { selection, multipleTableIds, openTableId } = editor;
    restoreEditor = () => {
      Object.assign(editor, {
        view,
        leftPanelTab,
        isLeftPanelOpen,
        rightPanelTab,
        isRightPanelOpen,
        selection,
        multipleTableIds,
        openTableId,
      });
    };
  }

  function closePanelsOverCanvas() {
    if (!matchMedia(leftPanelRoom).matches) {
      editor.isLeftPanelOpen = false;
    }
    if (!matchMedia(rightPanelRoom).matches) {
      editor.isRightPanelOpen = false;
    }
  }

  const shows: Record<TourView, () => void> = {
    tables: () => editor.showLeftPanelTab("tables"),
    canvas: () => editor.setView("canvas"),
    inspector: () => {
      editor.selectTable(tableIdToInspect() ?? null);
      editor.showLeftPanelTab("inspector");
    },
    code: () => {
      if (!matchMedia(rightPanelRoom).matches) {
        editor.isLeftPanelOpen = false;
      }
      editor.setView(editor.isSplitOffered ? "split" : "code");
    },
    issues: () => editor.showRightPanelTab("issues"),
  };

  return {
    show(view) {
      keepEditor();
      closePanelsOverCanvas();
      shows[view]();
    },
    restore() {
      restoreEditor?.();
      restoreEditor = null;
    },
  };
}
