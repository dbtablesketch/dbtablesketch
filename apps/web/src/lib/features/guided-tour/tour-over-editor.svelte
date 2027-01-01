<script lang="ts">
  // The guided tour on the real editor (NV-10.4, NV-10.5). It is put into the editor (`overEditor` of
  // diagram-editor.svelte), where it finds the editor's panels, selection and canvas.
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { createEditorTourStage } from "./editor-tour-stage.ts";
  import type { GuidedTour } from "./guided-tour.svelte.ts";
  import GuidedTourView from "./guided-tour-view.svelte";

  type Props = { tour: GuidedTour; startPagePath: string; onNewDiagram: () => void };

  let { tour, startPagePath, onNewDiagram }: Props = $props();

  const stage = createEditorTourStage({
    layout: useLayoutState(),
    selection: useSelectionState(),
    viewport: useViewportState(),
    index: useDiagramIndex(),
  });
</script>

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved -->
<GuidedTourView {tour} {stage} {startPagePath} {onNewDiagram} />
