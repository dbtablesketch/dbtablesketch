<!-- One finding of a review (AI-04.2): folded to its title until somebody looks at it, then with its reason,
  the tables it is about and what its change does, which follows the diagram, with Apply (AI-04.4). When
  the diagram has the change already or it does not fit any more, the card says so (AI-04.5). Everything
  the assistant wrote is plain text. -->
<script lang="ts">
  import { tick, untrack } from "svelte";

  import CheckIcon from "@lucide/svelte/icons/check";
  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ChangeLosses from "#lib/features/change-review/change-losses.svelte";
  import { namesAtOnce } from "#lib/features/change-review/names-at-once.ts";
  import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import type { AssistantFinding, FindingCheck } from "./assistant-chat.ts";
  import CoreSentence from "./core-sentence.svelte";
  import type { TableNames } from "./named-table.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    finding: AssistantFinding;
    /** For the ids on the page. */
    cardId: string;
    tableNames: TableNames;
    onLocateTable: (tableId: string) => void;
    /** What is known of its change on the diagram as it is now. */
    check: FindingCheck | null;
    /** Lists what the change does while the card is open, until the given function is called. */
    onListChanges: () => () => void;
    /** Gives why nothing was applied, else null. */
    onApply: () => Promise<string | null>;
    /** Whether it is one of those to review together. */
    isSelected: boolean;
    onSelect: (isSelected: boolean) => void;
    onDismiss: () => void;
    /** Whether the badge of a table asks for this card. */
    isAsked: boolean;
    /** Called when the card is opened, before the panel is laid out anew. */
    onOpened: () => void;
  };

  let {
    finding,
    cardId,
    tableNames,
    onLocateTable,
    check,
    onListChanges,
    onApply,
    isSelected,
    onSelect,
    onDismiss,
    isAsked,
    onOpened,
  }: Props = $props();

  const labels = answerCardMessages.findings;
  /** A change can add hundreds of tables, which would make the page wait. */
  const rowsAtOnce = 50;

  let isOpen = $state(false);
  let card = $state<HTMLElement | null>(null);
  let titleButton = $state<HTMLButtonElement | null>(null);
  let shownCount = $state(rowsAtOnce);
  let isApplying = $state(false);
  /** Why nothing was applied at the last click. */
  let notice = $state<string | null>(null);

  const listed = $derived(check?.state === "open" ? check.listed : null);
  const rows = $derived(listed?.changes.rows(true) ?? []);
  let areAllLossesNamed = $state(false);
  const losses = $derived(listed?.changes.losses(areAllLossesNamed ? Infinity : namesAtOnce) ?? []);
  /** Nobody applies what they did not see, and nobody loses what they did not read the name of. */
  const isAllShown = $derived(
    rows.length <= shownCount && losses.every(({ count, texts }) => count === texts.length),
  );

  const namedTables = $derived(
    finding.tableIds.flatMap((tableId) => {
      const name = tableNames.nameOf(tableId);
      return name === null ? [] : [{ tableId, name }];
    }),
  );

  $effect(() => {
    if (isOpen && finding.hasChange) {
      return untrack(() => onListChanges());
    }
  });

  function open() {
    isOpen = true;
    onOpened();
  }

  function close() {
    isOpen = false;
    notice = null;
  }

  /** Apply goes away once it is done. The card takes the focus, so that a held key does nothing more. */
  async function apply() {
    if (isApplying) {
      return;
    }
    isApplying = true;
    notice = null;
    try {
      notice = await onApply();
    } finally {
      isApplying = false;
    }
    await tick();
    const focused = document.activeElement;
    if (focused === document.body || (card?.contains(focused) && focused?.matches(":disabled"))) {
      card?.focus();
    }
  }

  $effect(() => {
    if (isAsked && titleButton !== null) {
      const button = titleButton;
      untrack(() => {
        open();
        void tick().then(() => {
          button.scrollIntoView({ block: "start" });
          button.focus({ preventScroll: true });
        });
      });
    }
  });
</script>

{#snippet problem(sentence: string)}
  <p class="text-xs wrap-anywhere text-muted-foreground" dir="auto" data-finding-problem>
    <CoreSentence {sentence} {tableNames} {onLocateTable} />
  </p>
{/snippet}

<div
  bind:this={card}
  role="group"
  aria-labelledby="{cardId}-title"
  tabindex="-1"
  class="rounded-md border text-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  data-finding
  data-finding-open={isOpen}
  data-finding-state={check?.state}
>
  <div class="flex items-start">
    <h3 class="min-w-0 flex-1">
      <button
        bind:this={titleButton}
        id="{cardId}-title"
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? cardId : undefined}
        aria-describedby={check?.state === "done" || check?.state === "unfit"
          ? `${cardId}-state`
          : undefined}
        class="flex w-full scroll-mt-3 items-start gap-1.5 rounded-md px-2 py-1.5 text-start font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        onclick={() => (isOpen ? close() : open())}
      >
        <ChevronRightIcon
          aria-hidden="true"
          class="mt-0.5 size-4 shrink-0 text-muted-foreground {isOpen ? 'rotate-90' : ''}"
        />
        <span class="min-w-0 wrap-anywhere" dir="auto">{finding.title}</span>
      </button>
    </h3>
    {#if check?.state === "done" || check?.state === "unfit"}
      <p
        id="{cardId}-state"
        class="flex shrink-0 items-center gap-1 px-2 py-2 text-xs text-muted-foreground"
      >
        {#if check.state === "done"}
          <CheckIcon aria-hidden="true" class="size-3.5" />
        {/if}
        {labels[check.state]}
      </p>
    {:else if finding.hasChange}
      <label class="flex shrink-0 px-2 py-2">
        <input
          type="checkbox"
          class="size-4 accent-blueprint"
          aria-label={labels.select(finding.title)}
          checked={isSelected}
          disabled={check === null}
          onchange={(event) => onSelect(event.currentTarget.checked)}
        />
      </label>
    {/if}
  </div>
  {#if isOpen}
    <div id={cardId} class="flex flex-col gap-2 border-t px-3 py-2">
      <p class="wrap-anywhere whitespace-pre-line" dir="auto" data-finding-reason>
        {finding.reason}
      </p>
      {#if namedTables.length > 0}
        <ul aria-label={labels.tables} class="flex flex-wrap gap-1" data-finding-tables>
          {#each namedTables as { tableId, name } (tableId)}
            <li class="min-w-0"><TableNameButton {name} {tableId} {onLocateTable} /></li>
          {/each}
        </ul>
      {/if}
      {#if finding.unknownTables.length > 0}
        <p class="text-xs wrap-anywhere text-muted-foreground" data-finding-problem>
          {labels.unknownTables(finding.unknownTables)}
        </p>
      {:else if finding.changeProblem !== null}
        <p class="text-xs wrap-anywhere text-muted-foreground" data-finding-problem>
          {labels.changeDoesNotRun}
          <span dir="auto"
            ><CoreSentence sentence={finding.changeProblem} {tableNames} {onLocateTable} /></span
          >
        </p>
      {:else if !finding.hasChange}
        <p class="text-xs text-muted-foreground" data-finding-problem>{labels.noChange}</p>
      {:else if check?.state === "done"}
        <p class="text-xs text-muted-foreground" data-finding-done>{labels.isDone}</p>
      {:else if check?.state === "unfit"}
        {@render problem(check.problem)}
      {:else}
        <div role="group" aria-label={labels.changes} class="flex flex-col gap-1">
          {#if listed === null}
            <p class="text-xs text-muted-foreground">{labels.loadingChanges}</p>
          {:else}
            {#await import("./finding-changes.svelte")}
              <p class="text-xs text-muted-foreground">{labels.loadingChanges}</p>
            {:then { default: FindingChangesList }}
              {#if losses.length > 0}
                <ChangeLosses {losses} onShowAll={() => (areAllLossesNamed = true)} />
              {/if}
              <FindingChangesList changes={listed.changes} rows={rows.slice(0, shownCount)} />
              {#if rows.length > shownCount}
                <button
                  type="button"
                  class="self-start rounded-sm text-xs underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  onclick={() => (shownCount += rowsAtOnce)}
                >
                  {labels.showMoreChanges(Math.min(rowsAtOnce, rows.length - shownCount))}
                </button>
              {/if}
              {#if !isAllShown}
                <p id="{cardId}-apply-reason" class="text-xs text-muted-foreground">
                  {labels.showAllToApply}
                </p>
              {/if}
            {:catch}
              <p class="text-xs text-muted-foreground" data-finding-problem>
                {assistantMessages.findings.notRead}
              </p>
            {/await}
          {/if}
        </div>
      {/if}
      <!-- On the page from the start, since only a change of it is read out. -->
      <p
        role="status"
        class={notice === null ? "sr-only" : "text-xs wrap-anywhere"}
        dir="auto"
        data-finding-notice
      >
        {notice ?? ""}
      </p>
      <div class="flex flex-wrap justify-end gap-2">
        {#if listed !== null}
          <Button
            variant="outline"
            size="xs"
            disabled={isApplying || !isAllShown}
            aria-label={labels.applyTitle(finding.title)}
            aria-describedby={isAllShown ? undefined : `${cardId}-apply-reason`}
            onclick={() => void apply()}
          >
            {labels.apply}
          </Button>
        {/if}
        <Button
          variant="ghost"
          size="xs"
          aria-label={labels.dismissTitle(finding.title)}
          onclick={onDismiss}
        >
          {labels.dismiss}
        </Button>
      </div>
    </div>
  {/if}
</div>
