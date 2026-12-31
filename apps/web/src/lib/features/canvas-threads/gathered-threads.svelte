<!-- The threads that are at one and the same spot (DS-13.4), of which one is chosen. -->
<script lang="ts">
  import CheckIcon from "@lucide/svelte/icons/check";
  import XIcon from "@lucide/svelte/icons/x";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

  import type { CanvasThread } from "./pin-places.ts";

  type Props = {
    threads: readonly CanvasThread[];
    onOpen: (threadId: string) => void;
    onClose: () => void;
  };

  let { threads, onOpen, onClose }: Props = $props();
</script>

<div class="flex items-center gap-2 border-b py-1.5 pr-1.5 pl-3">
  <h2 class="mr-auto text-sm font-medium">{canvasThreadMessages.threadsHere(threads.length)}</h2>
  <Button
    variant="ghost"
    size="icon-sm"
    class="text-muted-foreground"
    title={canvasThreadMessages.close}
    aria-label={canvasThreadMessages.close}
    onclick={onClose}
  >
    <XIcon aria-hidden="true" />
  </Button>
</div>
<ul class="min-h-0 overflow-y-auto p-1.5">
  {#each threads as thread (thread.threadId)}
    <li>
      <button
        type="button"
        data-gathered-thread={thread.threadId}
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        onclick={() => onOpen(thread.threadId)}
      >
        <span class="min-w-0 truncate {thread.isUnread ? 'font-medium' : ''}"
          >{thread.startedBy?.name ?? discussionMessages.deletedAccount}</span
        >
        <span class="mr-auto shrink-0 text-xs text-muted-foreground"
          >{canvasThreadMessages.answers(thread.answerCount)}</span
        >
        {#if thread.isResolved}
          <CheckIcon aria-hidden="true" class="size-3.5 shrink-0 text-muted-foreground" />
          <span class="sr-only">{discussionMessages.resolved}</span>
        {/if}
        {#if thread.isUnread}
          <span class="size-2 shrink-0 rounded-full bg-blueprint" data-unread-dot>
            <span class="sr-only">{discussionMessages.unread}</span>
          </span>
        {/if}
      </button>
    </li>
  {/each}
</ul>
