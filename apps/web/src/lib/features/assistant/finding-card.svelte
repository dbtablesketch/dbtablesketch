<!-- One finding of a review (AI-04.2): folded to its title until somebody looks at it, then with its reason,
  the tables it is about and what its change does. Without a change that can be applied it says why
  (AI-04.3). Everything the assistant wrote is plain text. -->
<script lang="ts">
  import { tick, untrack } from "svelte";

  import ChevronRightIcon from "@lucide/svelte/icons/chevron-right";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import type { AssistantFinding, FindingChanges } from "./assistant-chat.ts";
  import CoreSentence from "./core-sentence.svelte";
  import type { TableNames } from "./named-table.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    finding: AssistantFinding;
    /** For the ids on the page. */
    cardId: string;
    tableNames: TableNames;
    onLocateTable: (tableId: string) => void;
    onReadChanges: () => Promise<FindingChanges>;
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
    onReadChanges,
    onDismiss,
    isAsked,
    onOpened,
  }: Props = $props();

  const labels = assistantMessages.findings;

  let isOpen = $state(false);
  let titleButton = $state<HTMLButtonElement | null>(null);
  /** Read each time the card is opened, since the diagram may be another one by then. */
  let readingChanges = $state.raw<Promise<ShownChanges> | null>(null);

  const namedTables = $derived(
    finding.tableIds.flatMap((tableId) => {
      const name = tableNames.nameOf(tableId);
      return name === null ? [] : [{ tableId, name }];
    }),
  );

  type ShownChanges = {
    found: FindingChanges;
    FindingChangesList: typeof import("./finding-changes.svelte").default;
  };

  async function readChanges(): Promise<ShownChanges> {
    const [found, { default: FindingChangesList }] = await Promise.all([
      onReadChanges(),
      import("./finding-changes.svelte"),
    ]);
    return { found, FindingChangesList };
  }

  function open() {
    if (!isOpen && finding.hasChange) {
      readingChanges = readChanges();
    }
    isOpen = true;
    onOpened();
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

<div class="rounded-md border text-sm" data-finding data-finding-open={isOpen}>
  <h3>
    <button
      bind:this={titleButton}
      type="button"
      aria-expanded={isOpen}
      aria-controls={isOpen ? cardId : undefined}
      class="flex w-full scroll-mt-3 items-start gap-1.5 rounded-md px-2 py-1.5 text-start font-medium hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onclick={() => (isOpen ? (isOpen = false) : open())}
    >
      <ChevronRightIcon
        aria-hidden="true"
        class="mt-0.5 size-4 shrink-0 text-muted-foreground {isOpen ? 'rotate-90' : ''}"
      />
      <span class="min-w-0 wrap-anywhere" dir="auto">{finding.title}</span>
    </button>
  </h3>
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
      {:else if readingChanges !== null}
        <div role="group" aria-label={labels.changes} class="flex flex-col gap-1">
          {#await readingChanges}
            <p class="text-xs text-muted-foreground">{labels.loadingChanges}</p>
          {:then { found, FindingChangesList }}
            {#if "problem" in found}
              <p
                class="text-xs wrap-anywhere text-muted-foreground"
                dir="auto"
                data-finding-problem
              >
                <CoreSentence sentence={found.problem} {tableNames} {onLocateTable} />
              </p>
            {:else}
              <FindingChangesList changes={found.changes} />
            {/if}
          {:catch}
            <p class="text-xs text-muted-foreground" data-finding-problem>{labels.notRead}</p>
          {/await}
        </div>
      {:else}
        <p class="text-xs text-muted-foreground" data-finding-problem>{labels.noChange}</p>
      {/if}
      <Button
        variant="ghost"
        size="xs"
        class="self-end"
        aria-label={labels.dismissTitle(finding.title)}
        onclick={onDismiss}
      >
        {labels.dismiss}
      </Button>
    </div>
  {/if}
</div>
