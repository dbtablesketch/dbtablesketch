<!-- The findings of an answer, a card each (AI-04.2), and Review selected for several of them together
  (AI-04.4). Those that were dismissed are left out until Show
  dismissed brings them back (AI-04.6). -->
<script lang="ts" module>
  import type { FindingCheck, FindingPlace } from "./assistant-chat.ts";

  /** What the cards of an answer ask of the panel around them. */
  export type FindingActions = {
    /** The card that a badge on the canvas asks for, null for none. */
    asked: FindingPlace | null;
    /** A card was opened, by the person or since it was asked for. */
    onOpened: () => void;
    checkOf: (place: FindingPlace) => FindingCheck | null;
    onListChanges: (place: FindingPlace) => () => void;
    onApply: (place: FindingPlace) => Promise<string | null>;
    onReviewTogether: (answerId: string, positions: readonly number[]) => Promise<string | null>;
    onDismiss: (place: FindingPlace) => void;
    onShowDismissed: (answerId: string) => void;
  };
</script>

<script lang="ts">
  import { tick } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";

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

  const labels = answerCardMessages.findings;
  const headingId = $derived(`assistant-findings-${answerId}`);

  let list = $state<HTMLElement | null>(null);

  const cards = $derived(
    findings
      .map((finding, position) => ({ finding, position }))
      .filter(({ finding }) => !finding.isDismissed),
  );
  const selectedPositions = new SvelteSet<number>();
  /** Those of the selected ones that can be applied now. */
  const reviewablePositions = $derived(
    cards
      .map(({ position }) => position)
      .filter(
        (position) =>
          selectedPositions.has(position) &&
          actions.checkOf({ answerId, position })?.state === "open",
      ),
  );
  let isReviewing = $state(false);
  /** Why the selected ones were not reviewed at the last click. */
  let reviewNotice = $state<string | null>(null);

  function select(position: number, isSelected: boolean) {
    reviewNotice = null;
    if (isSelected) {
      selectedPositions.add(position);
    } else {
      selectedPositions.delete(position);
    }
  }

  /** The button is never disabled, since it has the focus again when the review is closed. */
  async function reviewSelected() {
    if (isReviewing) {
      return;
    }
    if (reviewablePositions.length === 0) {
      reviewNotice = labels.selectFirst;
      return;
    }
    isReviewing = true;
    reviewNotice = null;
    try {
      reviewNotice = await actions.onReviewTogether(answerId, reviewablePositions);
    } finally {
      isReviewing = false;
    }
  }

  const dismissedCount = $derived(findings.length - cards.length);

  /** The card with the button goes away, so the focus goes to the next one, or to Show dismissed. */
  async function dismiss(position: number, index: number) {
    actions.onDismiss({ answerId, position });
    await tick();
    const titles = list?.querySelectorAll<HTMLElement>("[data-finding] h2 button") ?? [];
    const next = titles[index] ?? titles[titles.length - 1];
    (next ?? list?.querySelector<HTMLElement>("[data-show-dismissed]"))?.focus();
  }

  /** The button goes away. */
  async function showDismissed() {
    actions.onShowDismissed(answerId);
    await tick();
    list?.querySelector<HTMLElement>("[data-finding] h2 button")?.focus();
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
            check={actions.checkOf({ answerId, position })}
            onListChanges={() => actions.onListChanges({ answerId, position })}
            onApply={() => actions.onApply({ answerId, position })}
            isSelected={selectedPositions.has(position)}
            onSelect={(isSelected) => select(position, isSelected)}
            onDismiss={() => void dismiss(position, index)}
            isAsked={actions.asked?.answerId === answerId && actions.asked.position === position}
            onOpened={actions.onOpened}
          />
        </li>
      {/each}
    </ol>
  {/if}
  {#if cards.some(({ finding }) => finding.hasChange)}
    <Button
      variant="outline"
      size="xs"
      class="self-start aria-disabled:opacity-50"
      aria-disabled={reviewablePositions.length === 0 || isReviewing}
      onclick={() => void reviewSelected()}
    >
      {labels.reviewSelected}
    </Button>
    <p
      role="status"
      class={reviewNotice === null ? "sr-only" : "text-xs wrap-anywhere"}
      dir="auto"
      data-findings-notice
    >
      {reviewNotice ?? ""}
    </p>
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
