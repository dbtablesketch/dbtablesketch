<!-- What the suggestion of an answer does, in one line of counts (AI-07.1), with View changes, or with
  Undo all once it is applied (AI-07.4). Apply stands in the review only (AI-07.2). -->
<script lang="ts">
  import { tick } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import ChangeLosses from "#lib/features/change-review/change-losses.svelte";
  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
  import { changeLossMessages } from "#lib/i18n/change-loss-messages.ts";
  import { afterFrame } from "#lib/state/after-frame.ts";

  import type { AssistantSuggestion } from "./assistant-chat.ts";

  type Props = {
    suggestion: AssistantSuggestion;
    /** The answer's id, for the ids on the page. */
    answerId: string;
    onViewChanges: () => void | Promise<void>;
    onUndoAll: () => void | Promise<void>;
  };

  let { suggestion, answerId, onViewChanges, onUndoAll }: Props = $props();

  /** What was applied is in the diagram already, with its issues in the Issues tab. */
  const effects = $derived(suggestion.state === "applied" ? undefined : suggestion.effects);
  const issueLists = $derived(
    effects === undefined
      ? []
      : (["newIssues", "solvedIssues"] as const)
          .map((list) => ({ list, ...effects[list] }))
          .filter(({ count }) => count > 0),
  );
  const reasonId = $derived(`assistant-suggestion-problem-${answerId}`);
  const countsId = $derived(`assistant-suggestion-counts-${answerId}`);
  const undoProblem = $derived(suggestion.state === "applied" ? suggestion.undoProblem : null);
  let line = $state<HTMLElement | null>(null);

  /** How long the review can still cover the panel once it was closed. */
  const framesUntilUncovered = 10;

  /**
   * View changes is gone once they are applied. The line takes the focus and not Undo all, so that a key
   * that is still held down from Apply undoes nothing.
   */
  async function viewChanges() {
    await onViewChanges();
    for (let frame = 0; frame < framesUntilUncovered; frame += 1) {
      await new Promise<void>((resolve) => afterFrame(() => resolve()));
      if (suggestion.state !== "applied" || line === null) {
        return;
      }
      line.focus();
      if (document.activeElement === line) {
        return;
      }
    }
  }

  /** Undo all goes away once that is done, or is off with a reason, and the focus stays in the line. */
  async function undoAll() {
    await onUndoAll();
    await tick();
    const focused = document.activeElement;
    if (focused === document.body || (line?.contains(focused) && focused?.matches(":disabled"))) {
      (line?.querySelector<HTMLElement>("button:enabled") ?? line)?.focus();
    }
  }
</script>

<div
  bind:this={line}
  role="group"
  aria-labelledby={countsId}
  tabindex="-1"
  class="flex flex-col items-start gap-2 rounded-md border px-3 py-2 text-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
  data-suggestion={suggestion.state}
>
  {#if effects !== undefined && effects.losses.length > 0}
    <ChangeLosses losses={effects.losses} />
  {/if}
  <p id={countsId} class="wrap-anywhere">
    {#if suggestion.state !== "open"}
      <span class="font-medium">{assistantMessages[suggestion.state]}:</span>
    {/if}
    {#if suggestion.counts !== null}
      <span data-suggestion-counts>{assistantMessages.counts(suggestion.counts)}</span>
    {/if}
  </p>
  {#each issueLists as { list, count, texts } (list)}
    <div class="w-full" data-suggestion-issues={list}>
      <p class="font-medium">{assistantMessages[list](count)}</p>
      <ul class="list-disc ps-5 wrap-anywhere">
        {#each texts as text, position (position)}
          <li dir="auto">{text}</li>
        {/each}
        {#if count > texts.length}
          <li>{changeLossMessages.more(count - texts.length)}</li>
        {/if}
      </ul>
    </div>
  {/each}
  {#if suggestion.problem !== null}
    <p class="wrap-anywhere" dir="auto" data-suggestion-problem>{suggestion.problem}</p>
  {/if}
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
    <Button
      variant="outline"
      size="xs"
      disabled={suggestion.viewProblem !== null}
      aria-describedby={suggestion.viewProblem === null ? undefined : reasonId}
      onclick={() => void viewChanges()}
    >
      {assistantMessages.viewChanges}
    </Button>
    {#if suggestion.viewProblem !== null}
      <p id={reasonId} class="text-muted-foreground">{suggestion.viewProblem}</p>
    {/if}
  {/if}
</div>
