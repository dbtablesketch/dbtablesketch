<!--
  The Discussions tab of the editor's right panel: loads the panel when it is first shown, says so
  meanwhile, and offers to try again when it did not come.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

  import type { EditorDiscussions } from "./editor-discussions.svelte.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** How often the diagram was opened here: what is new meanwhile is read with it. */
    openCount: number;
    onShowOnCanvas: (anchor: DiscussionAnchor) => void;
    whenCanvasShown: (then: () => void) => void;
  };

  let { discussions, openCount, onShowOnCanvas, whenCanvasShown }: Props = $props();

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
  {@const { DiscussionsPanel, discussions: panelState, userId, copyLink } = discussions.opened}
  <DiscussionsPanel
    discussions={panelState}
    reader={{ userId, level: discussions.level }}
    findObject={(kind, objectId) => discussions.findObject(kind, objectId)}
    {now}
    unreadCount={discussions.summary.unreadCount}
    {openCount}
    end={discussions.end}
    newThreadAnchor={() => discussions.selectedAnchor}
    {onShowOnCanvas}
    {whenCanvasShown}
    onCopyLink={(threadId) => void copyLink(threadId)}
  />
{:else}
  <div class="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
    {#if discussions.hasFailed}
      <p role="alert">{discussionCommandMessages.notLoaded}</p>
      <Button variant="outline" size="sm" onclick={() => void discussions.load()}>
        {discussionCommandMessages.tryAgain}
      </Button>
    {:else}
      <p role="status" class="text-muted-foreground">{discussionCommandMessages.loading}</p>
    {/if}
  </div>
{/if}
