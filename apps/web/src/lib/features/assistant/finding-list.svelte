<!-- The findings of an answer, a card each (AI-04.2). Those that were dismissed are left out until Show
  dismissed brings them back (AI-04.6). -->
<script lang="ts" module>
  import type { FindingChanges, FindingPlace } from "./assistant-chat.ts";

  /** What the cards of an answer ask of the panel around them. */
  export type FindingActions = {
    /** The card that a badge on the canvas asks for, null for none. */
    asked: FindingPlace | null;
    /** A card was opened, by the person or since it was asked for. */
    onOpened: () => void;
    onReadChanges: (place: FindingPlace) => Promise<FindingChanges>;
    onDismiss: (place: FindingPlace) => void;
    onShowDismissed: (answerId: string) => void;
  };
</script>

<script lang="ts">
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import type { AssistantFinding } from "./assistant-chat.ts";
  import FindingCard from "./finding-card.svelte";
  import type { TableNames } from "./named-table.ts";

  type Props = {
    answerId: string;
    findings: readonly AssistantFinding[];
    tableNames: TableNames;
    onLocateTable: (tableId: string) => void;
    actions: FindingActions;
  };

  let { answerId, findings, tableNames, onLocateTable, actions }: Props = $props();

  const labels = assistantMessages.findings;
  const headingId = $derived(`assistant-findings-${answerId}`);

  let list = $state<HTMLElement | null>(null);

  const cards = $derived(
    findings
      .map((finding, position) => ({ finding, position }))
      .filter(({ finding }) => !finding.isDismissed),
  );
  const dismissedCount = $derived(findings.length - cards.length);

  /** The card with the button goes away, so the focus goes to the next one, or to Show dismissed. */
  async function dismiss(position: number, index: number) {
    actions.onDismiss({ answerId, position });
    await tick();
    const titles = list?.querySelectorAll<HTMLElement>("[data-finding] h3 button") ?? [];
    const next = titles[index] ?? titles[titles.length - 1];
    (next ?? list?.querySelector<HTMLElement>("[data-show-dismissed]"))?.focus();
  }

  /** The button goes away. */
  async function showDismissed() {
    actions.onShowDismissed(answerId);
    await tick();
    list?.querySelector<HTMLElement>("[data-finding] h3 button")?.focus();
  }
</script>

<div
  bind:this={list}
  role="group"
  aria-labelledby={headingId}
  class="flex flex-col gap-2"
  data-findings
>
  <p id={headingId} class="text-xs font-medium text-muted-foreground">
    {labels.heading(cards.length)}
  </p>
  {#if cards.length > 0}
    <ol class="flex flex-col gap-1.5">
      {#each cards as { finding, position }, index (position)}
        <li>
          <FindingCard
            {finding}
            cardId="assistant-finding-{answerId}-{position}"
            {tableNames}
            {onLocateTable}
            onReadChanges={() => actions.onReadChanges({ answerId, position })}
            onDismiss={() => void dismiss(position, index)}
            isAsked={actions.asked?.answerId === answerId && actions.asked.position === position}
            onOpened={actions.onOpened}
          />
        </li>
      {/each}
    </ol>
  {/if}
  {#if dismissedCount > 0}
    <Button
      variant="ghost"
      size="xs"
      class="self-start"
      data-show-dismissed
      onclick={() => void showDismissed()}
    >
      {labels.showDismissed(dismissedCount)}
    </Button>
  {/if}
</div>
