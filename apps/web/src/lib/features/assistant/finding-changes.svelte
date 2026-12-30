<!-- What the change of a finding does (AI-04.2), a row each as the review of changes lists them, and all of
  them, since nobody should apply what they did not see. Loaded with the first card that has a change. -->
<script lang="ts">
  import "#lib/features/canvas-ui/change-marks.css";
  import ChangeReviewRow from "#lib/features/change-review/change-review-row.svelte";
  import { reviewSectionName } from "#lib/features/change-review/review-section-name.ts";
  import type { ReviewedChanges } from "#lib/features/change-review/reviewed-changes.ts";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  let { changes }: { changes: ReviewedChanges } = $props();

  const labels = assistantMessages.findings;
  /** A change can add hundreds of tables, which would make the page wait. */
  const rowsAtOnce = 50;

  const rows = $derived(changes.rows(true));
  let shownCount = $state(rowsAtOnce);
</script>

<ul class="overflow-hidden rounded-md border text-sm" data-finding-changes>
  {#each rows.slice(0, shownCount) as row (row.key)}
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
{#if rows.length > shownCount}
  <button
    type="button"
    class="self-start rounded-sm text-xs underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    onclick={() => (shownCount += rowsAtOnce)}
  >
    {labels.showMoreChanges(Math.min(rowsAtOnce, rows.length - shownCount))}
  </button>
{/if}
