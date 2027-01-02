<!--
  A discussion in the list (DS-02.3): what it is about, how it begins, the number of answers, and who
  wrote last and when. One that has something unread has a dot, which a screen reader hears as a word.
-->
<script lang="ts">
  import type { HTMLLiAttributes } from "svelte/elements";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { ListedThread } from "#lib/server-api/discussions-client.ts";

  import type { DiscussedObject } from "./discussion-object.ts";
  import { plainBeginning } from "./message-text/plain-beginning.ts";
  import MessageTime from "./message-time.svelte";
  import ObjectLabel from "./object-label.svelte";

  /** The list adds the attributes that place the row in it. */
  type Props = HTMLLiAttributes & {
    thread: ListedThread;
    discussedObject: DiscussedObject;
    now: Date;
    onOpen: () => void;
  };

  let { thread, discussedObject, now, onOpen, ...placeInList }: Props = $props();

  const beginning = $derived(
    thread.firstMessageBeginning === null
      ? null
      : plainBeginning(thread.firstMessageBeginning, thread.firstMessageMentions),
  );
  /** With its space, which the markup would lose at the end of a block. */
  const answersBefore = $derived(
    thread.answerCount > 0 ? `${discussionMessages.answers(thread.answerCount)} · ` : "",
  );
</script>

<li {...placeInList} data-discussion-row={thread.id}>
  <button
    type="button"
    id="discussion-row-{thread.id}"
    class="flex w-full flex-col gap-0.5 rounded-md px-2.5 py-2 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    onclick={onOpen}
  >
    <span class="flex w-full items-center gap-2 text-xs font-medium">
      <span class="min-w-0 flex-1"><ObjectLabel {discussedObject} /></span>
      {#if thread.isUnread}
        <span class="size-2 shrink-0 rounded-full bg-blueprint" data-unread-dot>
          <span class="sr-only">{discussionMessages.unread}</span>
        </span>
      {/if}
    </span>
    {#if beginning === null}
      <span class="text-sm text-muted-foreground italic">{discussionMessages.messageDeleted}</span>
    {:else}
      <span
        dir="auto"
        class="line-clamp-2 w-full text-sm wrap-anywhere {thread.isUnread ? 'font-medium' : ''}"
        data-discussion-beginning>{beginning}</span
      >
    {/if}
    <span class="w-full text-xs wrap-anywhere text-muted-foreground">
      {answersBefore}<bdi
        >{thread.newestMessage.author?.name ?? discussionMessages.deletedAccount}</bdi
      >
      · <MessageTime at={thread.newestMessage.createdAt} {now} />
    </span>
  </button>
</li>
