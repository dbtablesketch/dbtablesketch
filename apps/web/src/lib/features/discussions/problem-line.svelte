<!-- Why something failed, with Try again where that can help. -->
<script lang="ts">
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { DiscussionProblem } from "./discussion-problem.ts";

  let { problem, onTryAgain }: { problem: DiscussionProblem; onTryAgain?: () => void } = $props();

  /** The button goes away with the problem, so the focus moves to where the panel begins. */
  function tryAgain(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
    const button = event.currentTarget;
    const panel = button.closest("[data-discussions-panel]");
    onTryAgain?.();
    if (document.activeElement === button) {
      panel?.querySelector<HTMLElement>("[data-discussions-focus]")?.focus();
    }
  }
</script>

<div role="alert" class="flex flex-wrap items-baseline gap-x-2 text-xs text-destructive">
  <p class="min-w-0 wrap-anywhere">{problem.reason}</p>
  {#if onTryAgain}
    <button
      type="button"
      class="rounded-sm font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onclick={tryAgain}
    >
      {discussionMessages.tryAgain}
    </button>
  {/if}
</div>
