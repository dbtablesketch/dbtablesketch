<script lang="ts">
  // Everything the reviewed changes do, a row each (PR-03.2), beside the canvas: named schemas, the
  // tables with what changes in them, enums, groups and notes, then the layout changes when they are
  // asked for (PR-03.4) and the issues that come and go. A row says the old and the new value, and a
  // click shows it on the canvas. Only the rows near the view are in the page (PF-01.3).
  import { onMount, tick, untrack } from "svelte";

  import { WindowedRows } from "#lib/features/version-history/compare/windowed-rows.svelte.ts";
  import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";

  import ChangeReviewRow from "./change-review-row.svelte";
  import { reviewSectionName } from "./review-section-name.ts";
  import type { ReviewedChanges, ReviewEntryRow, ReviewRow } from "./reviewed-changes.ts";

  type Props = {
    changes: ReviewedChanges;
    rows: readonly ReviewRow[];
    /** The row stepped to last, which the list keeps in view; null before the first step. */
    currentKey: string | null;
    /** A click on a row. */
    onChoose: (row: ReviewEntryRow) => void;
  };

  let { changes, rows, currentKey, onChoose }: Props = $props();

  let scroller = $state<HTMLDivElement | null>(null);
  const windowed = new WindowedRows(() => rows);

  onMount(() => windowed.observe(scroller!));

  $effect(() => {
    const rowKey = currentKey;
    if (rowKey !== null) {
      untrack(() => void bringIntoView(rowKey));
    }
  });

  async function bringIntoView(rowKey: string): Promise<void> {
    await tick();
    await windowed.bringIntoView(rows.findIndex(({ key }) => key === rowKey));
  }
</script>

<!-- The list scrolls with the keyboard, so it takes focus. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  bind:this={scroller}
  role="region"
  aria-label={labels.list}
  tabindex="0"
  data-editor-region="change-review-list"
  data-testid="change-review-list"
  class="h-full overflow-y-auto bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
  onscroll={() => windowed.followScroll()}
>
  <div aria-hidden="true" style="height: {windowed.drawn.spaceAbove}px;"></div>
  <ul class="text-sm">
    {#each windowed.drawnRows as row, drawnPosition (row.key)}
      <li
        data-row-key={row.key}
        data-change={row.type === "heading" ? undefined : row.mark}
        aria-setsize={rows.length}
        aria-posinset={windowed.drawn.start + drawnPosition + 1}
        aria-current={row.key === currentKey ? "true" : undefined}
        class="scroll-my-2 border-b wrap-anywhere {row.key === currentKey
          ? 'outline-2 -outline-offset-2 outline-blueprint'
          : ''} {row.type !== 'heading' && row.mark
          ? 'bg-[color-mix(in_oklab,var(--change-color)_12%,var(--card))]'
          : ''}"
        {@attach windowed.measured}
      >
        {#if row.type === "heading"}
          <h2 class="bg-muted px-3 py-1.5 text-xs font-medium text-foreground">
            {reviewSectionName(row.section)}
          </h2>
        {:else}
          {@const text = changes.textOf(row)}
          {@const padding = row.isInTable ? "py-1.5 pr-3 pl-7" : "px-3 py-1.5"}
          {#if row.isStep || text.place.objectIds.length > 0}
            <button
              type="button"
              class="block w-full {padding} text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              onclick={() => onChoose(row)}><ChangeReviewRow {row} {text} /></button
            >
          {:else}
            <div class={padding}><ChangeReviewRow {row} {text} /></div>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
  <div aria-hidden="true" style="height: {windowed.drawn.spaceBelow}px;"></div>
</div>
