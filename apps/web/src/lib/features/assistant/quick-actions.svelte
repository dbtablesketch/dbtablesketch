<!-- The four things people ask first, in a chat without messages (AI-02.1). -->
<script lang="ts">
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantCommandMessages } from "#lib/i18n/assistant-command-messages.ts";

  import type { AssistantOpening } from "./assistant-opening.svelte.ts";
  import { quickActionIds, quickActionLabel, quickActionProblem } from "./quick-actions.ts";

  type Props = {
    opening: AssistantOpening;
    /** Whether nothing can be asked here; the panel says why. */
    isClosed: boolean;
  };

  let { opening, isClosed }: Props = $props();

  const labels = assistantCommandMessages.quickActions;
  const problemId = "assistant-quick-actions-problem";
  const problem = $derived(
    quickActionIds
      .map((id) => quickActionProblem(id, opening.diagram))
      .find((actionProblem) => actionProblem !== null) ?? null,
  );
</script>

<div role="group" aria-label={labels.group} class="flex flex-col gap-1.5" data-quick-actions>
  {#each quickActionIds as id (id)}
    {@const isUnavailable = quickActionProblem(id, opening.diagram) !== null}
    <Button
      variant="outline"
      class="h-auto w-full flex-col items-start gap-0.5 px-2.5 py-2 text-start whitespace-normal"
      disabled={isClosed || isUnavailable}
      aria-describedby={isUnavailable ? problemId : undefined}
      onclick={() => opening.choose(id)}
    >
      <span class="text-sm font-medium">{quickActionLabel(id, opening.diagram)}</span>
      <span class="text-xs font-normal text-muted-foreground">{labels.lines[id]}</span>
    </Button>
  {/each}
  {#if problem !== null}
    <p id={problemId} class="text-xs text-muted-foreground">{problem}</p>
  {/if}
</div>
