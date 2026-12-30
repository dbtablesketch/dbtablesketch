<!-- One message of the chat, of the person or of the assistant. Both texts show as DS-10.1's Markdown
  without links (AI-01.8). An answer goes on with its suggestion and with how it ended. -->
<script lang="ts">
  import CopyIcon from "@lucide/svelte/icons/copy";
  import RotateCcwIcon from "@lucide/svelte/icons/rotate-ccw";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import MessageText from "#lib/features/discussions/message-text/message-text.svelte";
  import { readMessageWithoutLinks } from "#lib/features/discussions/message-text/read-message.ts";
  import { copyText } from "#lib/features/sharing/copy-text.ts";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import AnswerText from "./answer-text.svelte";
  import type { ChatMessage } from "./assistant-chat.ts";
  import SuggestionLine from "./suggestion-line.svelte";

  type Props = {
    message: ChatMessage;
    /** The id of the table with this name, null when the diagram has none (AI-06.6). */
    findTableId: (tableName: string) => string | null;
    onLocateTable: (tableId: string) => void;
    onViewChanges: () => void;
    onUndoAll: () => void | Promise<void>;
    /** Left out where the rest cannot be asked for. */
    onContinue?: () => void;
    /** Left out for every answer but the last, and while nothing can be asked (AI-07.6). */
    onAskAgain?: () => void;
  };

  let {
    message,
    findTableId,
    onLocateTable,
    onViewChanges,
    onUndoAll,
    onContinue,
    onAskAgain,
  }: Props = $props();

  const personNodes = $derived(readMessageWithoutLinks(message.text));
</script>

{#snippet copyCode(code: string)}
  <Button variant="ghost" size="xs" onclick={() => void copyText(code, assistantMessages.codeCopy)}>
    <CopyIcon aria-hidden="true" />{assistantMessages.copyCode}
  </Button>
{/snippet}

{#snippet codeOrTable(code: string)}
  {@const tableId = findTableId(code)}
  {#if tableId === null}<code class="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">{code}</code
    >{:else}<button
      type="button"
      title={assistantMessages.showOnCanvas}
      class="rounded-sm bg-blueprint-soft px-1 py-0.5 text-start font-mono text-xs wrap-anywhere text-blueprint underline decoration-dotted underline-offset-2 hover:decoration-solid focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      data-locates-table={tableId}
      onclick={() => onLocateTable(tableId)}>{code}</button
    >{/if}
{/snippet}

{#if message.author === "person"}
  <li class="ms-6 flex flex-col gap-1 rounded-md bg-muted px-3 py-2" data-chat-message="person">
    <p class="text-xs font-medium text-muted-foreground">{assistantMessages.you}</p>
    <div data-chat-text><MessageText nodes={personNodes} codeBlockActions={copyCode} /></div>
  </li>
{:else}
  <li class="flex flex-col gap-2" data-chat-message="assistant">
    <p class="text-xs font-medium text-muted-foreground">{assistantMessages.assistant}</p>
    {#if message.text !== ""}
      <div data-chat-text>
        <AnswerText text={message.text} codeBlockActions={copyCode} inlineCode={codeOrTable} />
      </div>
    {/if}
    {#if message.status === "writing"}
      <p class="text-xs text-muted-foreground motion-safe:animate-pulse" data-answer-progress>
        {message.addedTableCount > 0
          ? assistantMessages.tablesSoFar(message.addedTableCount)
          : assistantMessages.writing}
      </p>
    {/if}
    {#if message.suggestion !== null}
      <SuggestionLine
        suggestion={message.suggestion}
        answerId={message.id}
        {onViewChanges}
        {onUndoAll}
      />
    {/if}
    {#if message.leftOutReasons.length > 0}
      <div class="text-xs text-muted-foreground" data-left-out>
        <p>{assistantMessages.leftOut}</p>
        <ul class="list-disc ps-5 wrap-anywhere">
          {#each message.leftOutReasons as reason, index (index)}
            <li dir="auto">{reason}</li>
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
