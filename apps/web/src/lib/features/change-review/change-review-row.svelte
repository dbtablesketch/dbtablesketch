<!-- One change of a review: its sign, what it is about, and the old and the new value (PR-03.2). It stands in
  the review's list and on the card of a finding, below an element with `data-change`, which has its color. -->
<script lang="ts">
  import { changeSigns } from "#lib/features/canvas-ui/change-marks.ts";
  import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
  import { compareListMessages as listLabels } from "#lib/i18n/compare-list-messages.ts";

  import type { ReviewEntryRow, ReviewRowText } from "./reviewed-changes.ts";

  let { row, text }: { row: ReviewEntryRow; text: ReviewRowText } = $props();
</script>

<span class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
  {#if row.mark}
    <span
      data-list-sign={changeSigns[row.mark]}
      class="inline-flex w-3 shrink-0 justify-center font-mono font-bold text-(--change-color) before:content-[attr(data-list-sign)]"
      ><span class="sr-only">{listLabels.marks[row.mark]}</span></span
    >
  {/if}
  <span class="text-xs text-muted-foreground">{text.kind}</span>
  <span
    class="min-w-0 {row.isInTable || row.type === 'issue' ? '' : 'font-medium'} {row.mark ===
    'removed'
      ? 'line-through'
      : ''}">{text.name}</span
  >
  {#if text.sinceLines.length > 0}
    <span
      data-edited-since
      class="rounded-sm border border-foreground/40 px-1 text-xs font-medium text-foreground"
      >{labels.editedSince}</span
    >
  {/if}
  {#if text.detail}
    <span class="min-w-0 font-mono text-xs text-muted-foreground">{text.detail}</span>
  {/if}
</span>
{#each text.sinceLines as line, lineIndex (lineIndex)}
  <span data-since-line class="mt-0.5 block text-[13px]">{line}</span>
{/each}
{#each text.lines as line, lineIndex (lineIndex)}
  <span data-change-line class="mt-0.5 block text-[13px]">{line}</span>
{/each}
