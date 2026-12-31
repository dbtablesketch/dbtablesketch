<!-- What the assistant offers to arrange (AI-06.7): the whole diagram, or the tables and groups it named.
  Nothing moves before the click, which is the question that Reset all positions asks in a dialog. -->
<script lang="ts">
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { namesAtOnce } from "#lib/features/change-review/names-at-once.ts";
  import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";
  import type { AnswerLayout } from "#lib/server-api/assistant-client.ts";

  import type { ArrangedObjects, ArrangeOutcome } from "./assistant-chat.ts";
  import type { NamedGroup, TableNames } from "./named-table.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    layout: AnswerLayout;
    /** For the ids on the page. */
    cardId: string;
    tableNames: TableNames;
    groups: readonly NamedGroup[];
    onLocateTable: (tableId: string) => void;
    onArrange: (objects: ArrangedObjects) => Promise<ArrangeOutcome>;
  };

  let { layout, cardId, tableNames, groups, onLocateTable, onArrange }: Props = $props();

  const labels = answerCardMessages.arranging;

  let card = $state<HTMLElement | null>(null);
  let areAllNamed = $state(false);
  let isArranging = $state(false);
  /** What came of the last click. */
  let outcome = $state<ArrangeOutcome | null>(null);

  const isWholeDiagram = $derived(layout.tableIds.length === 0 && layout.groupIds.length === 0);
  /** Those that the diagram still has. */
  const named = $derived([
    ...groups
      .filter(({ id }) => layout.groupIds.includes(id))
      .map(({ id, name }) => ({ id, name, isTable: false })),
    ...layout.tableIds.flatMap((id) => {
      const name = tableNames.nameOf(id);
      return name === null ? [] : [{ id, name, isTable: true }];
    }),
  ]);
  const shown = $derived(areAllNamed ? named : named.slice(0, namesAtOnce));

  /** The card takes the focus, so that a key that is still held down arranges nothing more. */
  async function arrange() {
    if (isArranging) {
      return;
    }
    isArranging = true;
    outcome = null;
    try {
      outcome = await onArrange(isWholeDiagram ? "all" : { ids: named.map(({ id }) => id) });
    } finally {
      isArranging = false;
    }
    await tick();
    const focused = document.activeElement;
    if (focused === document.body || card?.contains(focused)) {
      card?.focus();
    }
  }

  /** The button goes away. */
  async function showAllNames() {
    areAllNamed = true;
    await tick();
    card?.focus();
  }
</script>

<div
  bind:this={card}
  role="group"
  aria-labelledby="{cardId}-title"
  tabindex="-1"
  class="flex flex-col gap-2 rounded-md border px-3 py-2 text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  data-arrange
>
  <h2 id="{cardId}-title" class="font-medium">{labels.title}</h2>
  {#if isWholeDiagram || named.length > 0}
    <p class="text-xs text-muted-foreground">{isWholeDiagram ? labels.all : labels.some}</p>
    {#if named.length > 0}
      <ul aria-label={labels.names} class="flex flex-wrap items-center gap-1" data-arrange-names>
        {#each shown as { id, name, isTable } (id)}
          <li class="min-w-0">
            {#if isTable}
              <TableNameButton {name} tableId={id} {onLocateTable} />
            {:else}
              <span class="rounded-sm bg-muted px-1 py-0.5 text-xs wrap-anywhere">
                {labels.group(name)}
              </span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if named.length > shown.length}
        <button
          type="button"
          class="self-start rounded-sm text-xs underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          onclick={() => void showAllNames()}
        >
          {labels.showMore(named.length - shown.length)}
        </button>
      {/if}
    {/if}
  {:else}
    <p class="text-xs text-muted-foreground">{labels.areGone}</p>
  {/if}
  <!-- On the page from the start, since only a change of it is read out. -->
  <p role="status" class={outcome === null ? "sr-only" : "text-xs"} data-arrange-outcome>
    {outcome === null ? "" : labels.outcomes[outcome]}
  </p>
  {#if isWholeDiagram || named.length > 0}
    <Button
      variant="outline"
      size="xs"
      class="self-end"
      disabled={isArranging}
      aria-label={labels.runTitle}
      onclick={() => void arrange()}
    >
      {labels.run}
    </Button>
  {/if}
</div>
