<script lang="ts">
  // The one question of the website and the app (WS-11.2). Both answers look the same, and nothing
  // moves. It has a place of its own below the page: a page that is longer than the window scrolls
  // clear of it, and one that fills the window, such as the editor, gives it its height, so it
  // stands over no control and not over the status bar.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import type { UsageChoice } from "@dbtablesketch/usage-analytics";

  import { siteAddress } from "#lib/app-info.ts";
  import { usageAnalyticsMessages as labels } from "#lib/i18n/usage-analytics-messages.ts";

  let { onAnswer }: { onAnswer: (choice: UsageChoice) => void } = $props();

  let height = $state(0);

  $effect(() => {
    const root = document.documentElement;
    root.style.setProperty("--usage-question-height", `${height}px`);
    root.dataset.usageQuestionShown = "";
    return () => {
      root.style.removeProperty("--usage-question-height");
      delete root.dataset.usageQuestionShown;
    };
  });
</script>

<section
  aria-label={labels.regionLabel}
  data-usage-question
  class="sticky bottom-0 z-30 border-t bg-card text-card-foreground shadow-lg"
  bind:offsetHeight={height}
>
  <div
    class="mx-auto flex w-full max-w-5xl flex-col gap-3 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6"
  >
    <p>
      {labels.question}
      <!-- In a new tab, so an open diagram stays as it is. -->
      <a
        class="underline underline-offset-4 hover:text-blueprint"
        href="{siteAddress}privacy/"
        target="_blank"
        rel="external noopener">{labels.whatIsCounted}</a
      >
    </p>
    <div class="flex shrink-0 gap-2">
      <Button
        variant="outline"
        class="flex-1 sm:flex-none sm:min-w-28"
        onclick={() => onAnswer("accepted")}>{labels.accept}</Button
      >
      <Button
        variant="outline"
        class="flex-1 sm:flex-none sm:min-w-28"
        onclick={() => onAnswer("declined")}>{labels.decline}</Button
      >
    </div>
  </div>
</section>

<style>
  :global(html[data-usage-question-shown] .h-dvh) {
    height: calc(100dvh - var(--usage-question-height));
  }

  /* Messages show above the question, not over its answers. */
  :global(html[data-usage-question-shown] [data-sonner-toaster]) {
    translate: 0 calc(-1 * var(--usage-question-height));
  }
</style>
