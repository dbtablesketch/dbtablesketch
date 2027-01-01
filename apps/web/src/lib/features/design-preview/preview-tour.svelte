<script lang="ts">
  // The guided tour in the design preview (NV-10), for the owner's look: `?show=tour` from its first
  // step, `?show=tour-end` at its end. `&sharing` adds the step that only a server has.
  import { goto } from "$app/navigation";

  import { GuidedTour } from "#lib/features/guided-tour/guided-tour.svelte.ts";
  import GuidedTourView from "#lib/features/guided-tour/guided-tour-view.svelte";
  import { tourSteps } from "#lib/features/guided-tour/tour-steps.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import { usePreviewDiagram } from "./preview-diagram.svelte.ts";
  import { createPreviewTourStage } from "./preview-tour-stage.ts";

  type Props = { isAtEnd: boolean; isOnServer: boolean; startPagePath: string };

  let { isAtEnd, isOnServer, startPagePath }: Props = $props();

  const diagram = usePreviewDiagram();
  // svelte-ignore state_referenced_locally
  const tour = new GuidedTour(tourSteps({ isOnServer }));
  // svelte-ignore state_referenced_locally
  if (isAtEnd) {
    tour.skip();
  }
  const stage = createPreviewTourStage(useEditorPreviewState(), () => diagram.tables[0]?.id);
</script>

<!-- The preview makes no diagrams, so New diagram goes to the page that does. -->
<!-- eslint-disable svelte/no-navigation-without-resolve -- the place's address, resolved -->
<GuidedTourView {tour} {stage} {startPagePath} onNewDiagram={() => void goto(startPagePath)} />
