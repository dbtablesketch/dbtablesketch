<!-- What the change of a finding does (AI-04.2), a row each as the review of changes lists them, and all of
  them, since nobody should apply what they did not see. Loaded with the first card that has a change. -->
<script lang="ts">
  import "#lib/features/canvas-ui/change-marks.css";
  import ChangeReviewRow from "#lib/features/change-review/change-review-row.svelte";
  import { reviewSectionName } from "#lib/features/change-review/review-section-name.ts";
  import type { ReviewedChanges, ReviewRow } from "#lib/features/change-review/reviewed-changes.ts";

  type Props = {
    changes: ReviewedChanges;
    /** Those that are drawn. */
    rows: readonly ReviewRow[];
  };

  let { changes, rows }: Props = $props();
</script>

<ul class="overflow-hidden rounded-md border text-sm" data-finding-changes>
  {#each rows as row (row.key)}
    <li
      data-change={row.type === "heading" ? undefined : row.mark}
      class="border-b wrap-anywhere last:border-b-0 {row.type !== 'heading' && row.mark
        ? 'bg-[color-mix(in_oklab,var(--change-color)_12%,var(--card))]'
        : ''}"
    >
      {#if row.type === "heading"}
        <p class="bg-muted px-2 py-1 text-xs font-medium">{reviewSectionName(row.section)}</p>
      {:else}
        <div class={row.isInTable ? "py-1 pr-2 pl-5" : "px-2 py-1"}>
          <ChangeReviewRow {row} text={changes.textOf(row)} />
        </div>
      {/if}
    </li>
  {/each}
</ul>
