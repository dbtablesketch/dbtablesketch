<!-- What the suggestion of an answer does, in one line of counts (AI-07.1), with View changes, or with
  Undo all once it is applied (AI-07.4). Apply stands in the review only (AI-07.2). -->
<script lang="ts">
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import type { AssistantSuggestion } from "./assistant-chat.ts";

  type Props = {
    suggestion: AssistantSuggestion;
    /** The answer's id, for the ids on the page. */
    answerId: string;
    onViewChanges: () => void;
    onUndoAll: () => void;
  };

  let { suggestion, answerId, onViewChanges, onUndoAll }: Props = $props();

  const reasonId = $derived(`assistant-undo-problem-${answerId}`);
  const undoProblem = $derived(suggestion.state === "applied" ? suggestion.undoProblem : null);
  let line = $state<HTMLElement | null>(null);

  /** Undo all goes away with the click, so the focus moves to what stands there then. */
  async function undoAll() {
    onUndoAll();
    await tick();
    if (document.activeElement === document.body) {
      line?.querySelector("button")?.focus();
    }
  }
</script>

<div
  bind:this={line}
  class="flex flex-col items-start gap-2 rounded-md border px-3 py-2 text-xs"
  data-suggestion={suggestion.state}
>
  <p class="wrap-anywhere">
    {#if suggestion.state !== "open"}
      <span class="font-medium">{assistantMessages[suggestion.state]}:</span>
    {/if}
    <span data-suggestion-counts>{assistantMessages.counts(suggestion.counts)}</span>
  </p>
  {#if suggestion.state === "applied"}
    <Button
      variant="outline"
      size="xs"
      disabled={undoProblem !== null}
      aria-describedby={undoProblem === null ? undefined : reasonId}
      onclick={() => void undoAll()}
    >
      {assistantMessages.undoAll}
    </Button>
    {#if undoProblem !== null}
      <p id={reasonId} class="text-muted-foreground">{undoProblem}</p>
    {/if}
  {:else}
    <Button variant="outline" size="xs" onclick={onViewChanges}>
      {assistantMessages.viewChanges}
    </Button>
  {/if}
</div>
