<!--
  What a tab of the right panel shows of the discussions: loads the panel when it is first shown, says so
  meanwhile, and offers to try again when it did not come.
-->
<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";

  import type { EditorDiscussions } from "./editor-discussions.svelte.ts";
  import type { OpenedDiscussions } from "./open-discussions.ts";

  type Props = {
    discussions: EditorDiscussions;
    loadingText: string;
    notLoadedText: string;
    /** The panel, with the time that it tells times from. */
    panel: Snippet<[OpenedDiscussions, Date]>;
  };

  let { discussions, loadingText, notLoadedText, panel }: Props = $props();

  /** The times in the panel are told from here, to the minute. */
  let now = $state.raw(new Date());

  // Also when it has to be opened anew, after another account was signed in.
  $effect(() => {
    if (discussions.opened === null && !discussions.hasFailed) {
      untrack(() => void discussions.load());
    }
  });

  onMount(() => {
    void discussions.load();
    const minuteTimer = setInterval(() => (now = new Date()), 60_000);
    return () => clearInterval(minuteTimer);
  });
</script>

{#if discussions.opened}
  {@render panel(discussions.opened, now)}
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
    {#if discussions.hasFailed}
      <p role="alert">{notLoadedText}</p>
      <Button variant="outline" size="sm" onclick={() => void discussions.load()}>
        {discussionCommandMessages.tryAgain}
      </Button>
    {:else}
      <p role="status" class="text-muted-foreground">{loadingText}</p>
    {/if}
  </div>
{/if}
