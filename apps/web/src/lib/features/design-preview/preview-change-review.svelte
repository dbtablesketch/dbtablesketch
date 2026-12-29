<script lang="ts">
  // The review of changes on the design preview (`?show=changes`): a core tries the preview's patch
  // on its diagram, and Apply makes the changes there as one undo step.
  import { onMount } from "svelte";

  import ChangeReview from "#lib/features/change-review/change-review.svelte";
  import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
  import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";

  import { applyPreviewChanges, reviewPreviewChanges } from "./preview-changes.ts";
  import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

  type Props = { diagram: PreviewDiagram; gridStep: number | null; onClose: () => void };

  let { diagram, gridStep, onClose }: Props = $props();

  const title = "Add wishlists";
  let reviewed = $state.raw<ReviewedPatch | null>(null);
  let refusal = $state<string | null>(null);

  onMount(async () => {
    try {
      reviewed = await reviewPreviewChanges(diagram, startShortSession, gridStep);
    } catch (error) {
      refusal = error instanceof Error ? error.message : String(error);
    }
  });

  async function apply(shown: ReviewedPatch): Promise<void> {
    applyPreviewChanges(diagram, shown, title);
    onClose();
  }
</script>

<ChangeReview class="fixed inset-0 z-50" {title} {reviewed} {refusal} onApply={apply} {onClose} />
