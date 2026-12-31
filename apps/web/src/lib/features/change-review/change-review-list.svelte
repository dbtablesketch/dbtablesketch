<script lang="ts">
  // Everything the reviewed changes do, a row each (PR-03.2), beside the canvas: named schemas, the
  // tables with what changes in them, enums, groups and notes, then the layout changes when they are
  // asked for (PR-03.4) and the issues that come and go. A row says the old and the new value, and a
  // click shows it on the canvas. Only the rows near the view are in the page (PF-01.3).
  import { onMount, tick, untrack } from "svelte";

  import { changeSigns } from "#lib/features/canvas-ui/change-marks.ts";
  import { WindowedRows } from "#lib/features/version-history/compare/windowed-rows.svelte.ts";
  import { changeReviewMessages as labels } from "#lib/i18n/change-review-messages.ts";
  import { compareListMessages as listLabels } from "#lib/i18n/compare-list-messages.ts";

  import type {
    ReviewedChanges,
    ReviewEntryRow,
    ReviewRow,
    ReviewRowText,
    ReviewSection,
  } from "./reviewed-changes.ts";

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

  function sectionName(section: ReviewSection): string {
    return section in labels.sections
      ? labels.sections[section as keyof typeof labels.sections]
      : listLabels.sections[section as keyof typeof listLabels.sections];
  }
</script>

{#snippet rowContent(row: ReviewEntryRow, text: ReviewRowText)}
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
{/snippet}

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
            {sectionName(row.section)}
          </h2>
        {:else}
          {@const text = changes.textOf(row)}
          {@const padding = row.isInTable ? "py-1.5 pr-3 pl-7" : "px-3 py-1.5"}
          {#if row.isStep || text.place.objectIds.length > 0}
            <button
              type="button"
              class="block w-full {padding} text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              onclick={() => onChoose(row)}>{@render rowContent(row, text)}</button
            >
          {:else}
            <div class={padding}>{@render rowContent(row, text)}</div>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
  <div aria-hidden="true" style="height: {windowed.drawn.spaceBelow}px;"></div>
</div>
