<!-- One message of the chat, of the person or of the assistant. Both texts show as DS-10.1's Markdown
  without links (AI-01.8). An answer goes on with its suggestion and with how it ended. -->
<script lang="ts" module>
  /** Made once: a long chat has thousands of these buttons. */
  const copyCodeClass = buttonVariants({ variant: "ghost", size: "xs" });
</script>

<script lang="ts">
  import { onMount, tick } from "svelte";

  import CopyIcon from "@lucide/svelte/icons/copy";
  import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";

  import { Button, buttonVariants } from "@dbtablesketch/ui/components/ui/button/index.js";

  import MessageText from "#lib/features/discussions/message-text/message-text.svelte";
  import { readMessageWithoutLinks } from "#lib/features/discussions/message-text/read-message.ts";
  import { copyText } from "#lib/features/sharing/copy-text.ts";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import { answerCards, needsAnswerCards } from "./answer-cards-loading.svelte.ts";
  import AnswerText from "./answer-text.svelte";
  import type { ArrangedObjects, ArrangeOutcome, ChatMessage } from "./assistant-chat.ts";
  import CoreSentence from "./core-sentence.svelte";
  import type { FindingActions } from "./finding-list.svelte";
  import type { NamedGroup, TableNames } from "./named-table.ts";
  import { likelyHeight, skippedOutOfView } from "./skipped-out-of-view.ts";
  import TableNameButton from "./table-name-button.svelte";

  type Props = {
    message: ChatMessage;
    /** The diagram's tables, which an answer can name (AI-06.6). */
    tableNames: TableNames;
    groups: readonly NamedGroup[];
    onLocateTable: (tableId: string) => void;
    onArrange: (objects: ArrangedObjects) => Promise<ArrangeOutcome>;
    /** Is done once the review of the changes is closed. */
    onViewChanges: () => void | Promise<void>;
    onUndoAll: () => void | Promise<void>;
    findingActions: FindingActions;
    /** Left out where the rest cannot be asked for. */
    onContinue?: () => void;
    /** Left out for every answer but the last, and while nothing can be asked (AI-07.6). */
    onAskAgain?: () => void;
    /** Whether it is far enough from the newest message to be skipped while it is out of view. */
    isSkippedOutOfView: boolean;
    /** Changes what is above everything that was drawn, without moving that. */
    growAbove: (change: () => void) => void;
    /** Called once all of the message is on the page. */
    onDrawn: () => void;
  };

  let {
    message,
    tableNames,
    groups,
    onLocateTable,
    onArrange,
    onViewChanges,
    onUndoAll,
    findingActions,
    onContinue,
    onAskAgain,
    isSkippedOutOfView,
    growAbove,
    onDrawn,
  }: Props = $props();

  const personNodes = $derived(readMessageWithoutLinks(message.text));

  const skippedClass = $derived(isSkippedOutOfView ? skippedOutOfView : "");
  /** Nothing for the newest messages: the one that is written has another length with every piece. */
  const skippedHeight = $derived(isSkippedOutOfView ? likelyHeight(message.text.length) : null);

  onMount(() => {
    // The text of an answer tells this itself.
    if (message.author === "person" || message.text === "") {
      onDrawn();
    }
  });

  let answer = $state<HTMLElement | null>(null);

  /** The button goes away once the cards are there, and the focus goes to the first of them. */
  async function loadCardsAgain() {
    await answerCards.load();
    await tick();
    if (document.activeElement === document.body) {
      answer
        ?.querySelector<HTMLElement>("[data-findings] button, [data-suggestion], [data-arrange]")
        ?.focus();
    }
  }
</script>

{#snippet copyCode(code: string)}
  <button
    type="button"
    data-slot="button"
    class={copyCodeClass}
    onclick={() => void copyText(code, assistantMessages.codeCopy)}
  >
    <CopyIcon aria-hidden="true" />{assistantMessages.copyCode}
  </button>
{/snippet}

{#snippet codeOrTable(code: string)}
  {@const tableId = tableNames.find(code)}
  {#if tableId === null}<code class="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{code}</code
    >{:else}<TableNameButton name={code} {tableId} {onLocateTable} />{/if}
{/snippet}

{#if message.author === "person"}
  <li
    class="ms-6 flex flex-col gap-1 rounded-md bg-muted px-3 py-2 {skippedClass}"
    style:contain-intrinsic-block-size={skippedHeight}
    data-chat-message="person"
  >
    <p class="text-xs font-medium text-muted-foreground">{assistantMessages.you}</p>
    <div data-chat-text><MessageText nodes={personNodes} codeBlockActions={copyCode} /></div>
  </li>
{:else}
  <li
    bind:this={answer}
    class="flex flex-col gap-2 {skippedClass}"
    style:contain-intrinsic-block-size={skippedHeight}
    data-chat-message="assistant"
  >
    <p class="text-xs font-medium text-muted-foreground">{assistantMessages.assistant}</p>
    {#if message.text !== ""}
      <div data-chat-text>
        <AnswerText
          text={message.text}
          codeBlockActions={copyCode}
          inlineCode={codeOrTable}
          {growAbove}
          {onDrawn}
        />
      </div>
    {/if}
    {#if message.status === "writing"}
      <p class="text-xs text-muted-foreground motion-safe:animate-pulse" data-answer-progress>
        {message.addedTableCount > 0
          ? assistantMessages.tablesSoFar(message.addedTableCount)
          : assistantMessages.writing}
      </p>
    {/if}
    {#if answerCards.loaded !== null}
      {@const { ArrangeCard, FindingList, SuggestionLine } = answerCards.loaded}
      {#if message.findings !== undefined && message.findings.length > 0}
        <FindingList
          answerId={message.id}
          findings={message.findings}
          {tableNames}
          {onLocateTable}
          actions={findingActions}
        />
      {/if}
      {#if message.suggestion !== null}
        <SuggestionLine
          suggestion={message.suggestion}
          answerId={message.id}
          {onViewChanges}
          {onUndoAll}
        />
      {/if}
      {#if message.layout !== undefined}
        <ArrangeCard
          layout={message.layout}
          cardId="assistant-arrange-{message.id}"
          {tableNames}
          {groups}
          {onLocateTable}
          {onArrange}
        />
      {/if}
    {:else if answerCards.hasFailed && needsAnswerCards(message)}
      <div
        class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
        data-cards-failed
      >
        <p role="alert">{assistantMessages.cardsNotLoaded}</p>
        <Button variant="outline" size="xs" onclick={() => void loadCardsAgain()}>
          {assistantMessages.tryAgain}
        </Button>
      </div>
    {/if}
    {#if message.leftOutReasons.length > 0}
      <div class="text-xs text-muted-foreground" data-left-out>
        <p>{assistantMessages.leftOut}</p>
        <ul class="list-disc ps-5 wrap-anywhere">
          {#each message.leftOutReasons as reason, index (index)}
            <li dir="auto">
              <CoreSentence sentence={reason} {tableNames} {onLocateTable} />
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if message.status === "stopped"}
      <p class="text-xs text-muted-foreground">{assistantMessages.stopped}</p>
    {:else if message.status === "failed"}
      <p class="text-xs text-muted-foreground">{assistantMessages.brokeOff}</p>
    {:else if message.status === "cut_off"}
      <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <p>{assistantMessages.cutOff}</p>
        {#if onContinue}
          <Button variant="outline" size="xs" onclick={onContinue}>
            {assistantMessages.continueAnswer}
          </Button>
        {/if}
      </div>
    {/if}
    {#if onAskAgain}
      {@const isApplied = message.suggestion?.state === "applied"}
      {@const reasonId = `assistant-ask-again-${message.id}`}
      <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Button
          variant="ghost"
          size="xs"
          disabled={isApplied}
          aria-describedby={isApplied ? reasonId : undefined}
          onclick={onAskAgain}
        >
          <RotateCcwIcon aria-hidden="true" />{assistantMessages.askAgain}
        </Button>
        {#if isApplied}
          <p id={reasonId}>{assistantMessages.undoBeforeAskingAgain}</p>
        {/if}
      </div>
    {/if}
  </li>
{/if}
