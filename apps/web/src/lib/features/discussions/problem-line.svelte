<!-- Why something failed, with Try again where that can help. -->
<script lang="ts">
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { DiscussionProblem } from "./discussion-problem.ts";

  let { problem, onTryAgain }: { problem: DiscussionProblem; onTryAgain?: () => void } = $props();
</script>

<div role="alert" class="flex flex-wrap items-baseline gap-x-2 text-xs text-destructive">
  <p class="min-w-0 wrap-anywhere">{problem.reason}</p>
  {#if onTryAgain}
    <button
      type="button"
      class="rounded-sm font-medium underline underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      onclick={onTryAgain}
    >
      {discussionMessages.tryAgain}
    </button>
  {/if}
</div>
