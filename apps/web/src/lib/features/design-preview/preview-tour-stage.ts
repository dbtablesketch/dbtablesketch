// The guided tour's stage on the design preview's editor (NV-10.4). The preview remembers no layout
// while it shows the tour (preview-editor.svelte), and it builds every line, so the canvas is not moved.
import { createTourStage } from "#lib/features/guided-tour/layout-tour-stage.ts";
import type { TourStage } from "#lib/features/guided-tour/tour-stage.ts";

import type { EditorPreviewState } from "./editor-preview-state.svelte.ts";

/** `tableIdToInspect` is selected while the Inspector is shown. */
export function createPreviewTourStage(
  editor: EditorPreviewState,
  tableIdToInspect: () => string | undefined,
): TourStage {
  return createTourStage({
    layout: editor,
    inspectTable() {
      const { selection, multipleTableIds, openTableId } = editor;
      editor.selectTable(tableIdToInspect() ?? null);
      return {
        putBack: () => void Object.assign(editor, { selection, multipleTableIds, openTableId }),
      };
    },
  });
}
