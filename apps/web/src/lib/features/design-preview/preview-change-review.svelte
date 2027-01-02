<script lang="ts">
  // The review of changes on the design preview: its own patch (`?show=changes`), which a core tries
  // on its diagram, or the changes of an answer. Apply makes them there as one undo step.
  import { onMount, untrack } from "svelte";

  import ChangeReview from "#lib/features/change-review/change-review.svelte";
  import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
  import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";

  import { previewChanges } from "./preview-change-operations.ts";
  import {
    applyPreviewChanges,
    reviewPreviewChanges,
    type PreviewReview,
  } from "./preview-changes.ts";
  import type { PreviewDiagram } from "./preview-diagram.svelte.ts";

  type Props = {
    diagram: PreviewDiagram;
    gridStep: number | null;
    /** An answer's changes, tried already; null for the preview's own. */
    answerReview: PreviewReview | null;
    onEnd: (outcome: "applied" | "closed") => void;
  };

  let { diagram, gridStep, answerReview, onEnd }: Props = $props();

  // One review is open from its start to its end, and the page takes this away in between.
  const { title, undoLabel } = untrack(
    () => answerReview ?? { title: "Add wishlists", undoLabel: "Add wishlists" },
  );
  let reviewed = $state.raw<ReviewedPatch | null>(untrack(() => answerReview?.reviewed ?? null));
  let refusal = $state<string | null>(untrack(() => answerReview?.refusal ?? null));
  const unfitting = untrack(() => answerReview?.unfitting ?? null);
  const proposal = untrack(() => answerReview?.proposal);

  onMount(async () => {
    if (reviewed !== null || unfitting !== null) {
      return;
    }
    try {
      const patch = { operations: previewChanges, givesIds: false };
      reviewed = await reviewPreviewChanges(diagram, patch, startShortSession, gridStep);
    } catch (error) {
      refusal = error instanceof Error ? error.message : String(error);
    }
  });

  async function apply(shown: ReviewedPatch): Promise<void> {
    if (proposal && !(await proposal.askBeforeApplying())) {
      return;
    }
    applyPreviewChanges(diagram, shown, undoLabel);
    onEnd("applied");
  }
</script>

<ChangeReview
  class="fixed inset-0 z-50"
  {title}
  {reviewed}
  {unfitting}
  about={proposal?.about}
  isApplyOffered={proposal?.isApplyOffered() ?? true}
  {refusal}
  onApply={apply}
  onClose={() => onEnd("closed")}
/>
