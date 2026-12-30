<!--
  The Proposals tab of the editor's right panel: loads the panel when it is first shown, says so
  meanwhile, and offers to try again when it did not come.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import type { EditorProposals } from "./editor-proposals.svelte.ts";

  type Props = {
    proposals: EditorProposals;
    /** Handed over, since a development build keeps an unused component with all it imports. */
    words: { loading: string; notLoaded: string; tryAgain: string };
  };

  let { proposals, words }: Props = $props();

  // The tab is made anew each time it is shown, and a message may have been missed since.
  onMount(() => {
    if (proposals.opened !== null) {
      proposals.live.readSoon();
    }
  });

  // Also when it has to be opened anew, after another account was signed in.
  $effect(() => {
    if (proposals.opened === null && !proposals.hasFailed) {
      untrack(() => void proposals.load());
    }
  });
</script>

{#if proposals.opened}
  {@const { ProposalsPanel, proposals: panelState, userId } = proposals.opened}
  <ProposalsPanel
    proposals={panelState}
    reader={{ userId, level: proposals.level }}
    end={proposals.end}
  />
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
    {#if proposals.hasFailed}
      <p role="alert">{words.notLoaded}</p>
      <Button variant="outline" size="sm" onclick={() => void proposals.load()}>
        {words.tryAgain}
      </Button>
    {:else}
      <p role="status" class="text-muted-foreground">{words.loading}</p>
    {/if}
  </div>
{/if}
