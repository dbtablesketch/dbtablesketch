<!-- The list of discussions (DS-02.3): Open and Resolved, New discussion and Mark all as read. -->
<script lang="ts">
  import CheckCheckIcon from "@lucide/svelte/icons/check-check";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import MessageSquarePlusIcon from "@lucide/svelte/icons/message-square-plus";
  import { onMount } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { tabIndexAfterKey } from "#lib/components/tab-keys.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionAnchor, DiscussionStatus } from "#lib/server-api/discussions-client.ts";

  import type { DiscussedObject } from "./discussion-object.ts";
  import type { DiscussionsState } from "./discussions-state.svelte.ts";
  import ObjectLabel from "./object-label.svelte";
  import ProblemLine from "./problem-line.svelte";
  import ThreadListRow from "./thread-list-row.svelte";
  import UnsentText from "./unsent-text.svelte";

  type Props = {
    discussions: DiscussionsState;
    canWrite: boolean;
    /** What it says to somebody who may not write. */
    readOnlyReason: string;
    describeObject: (anchor: DiscussionAnchor) => DiscussedObject;
    now: Date;
    /** How far the list was scrolled, which outlives it (DS-02.3). */
    scrollPlace: number;
    onOpenThread: (threadId: string) => void;
    /** Why no new discussion can be started now, null when one can. */
    newThreadProblem: string | null;
    onNewThread: () => void;
  };

  let {
    discussions,
    canWrite,
    readOnlyReason,
    describeObject,
    now,
    scrollPlace = $bindable(),
    onOpenThread,
    newThreadProblem,
    onNewThread,
  }: Props = $props();

  const statuses: DiscussionStatus[] = ["open", "resolved"];
  const emptyText = $derived(
    discussions.listedAnchor !== null
      ? discussionMessages.noneHere
      : discussions.status === "open"
        ? discussionMessages.noOpen
        : discussionMessages.noResolved,
  );
  const hasUnread = $derived(discussions.listedThreads.some((thread) => thread.isUnread));

  let scroller = $state<HTMLElement | null>(null);
  /** The next page is read before the end comes into view. */
  const readAheadHeight = 400;

  onMount(() => {
    if (scroller) {
      scroller.scrollTop = scrollPlace;
    }
  });

  function readMoreNearEnd() {
    // A hidden panel has no height: it would read page after page.
    if (
      scroller &&
      scroller.clientHeight > 0 &&
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < readAheadHeight
    ) {
      void discussions.showMore();
    }
  }

  // Also where the threads do not fill the panel, or none of a page is about the listed object.
  $effect(() => {
    if (discussions.list.kind === "ready" && !discussions.isReading) {
      readMoreNearEnd();
    }
  });

  function chooseStatus(status: DiscussionStatus) {
    scrollPlace = 0;
    void discussions.showStatus(status);
  }

  function chooseStatusWithKeyboard(event: KeyboardEvent, index: number) {
    const nextStatus = statuses[tabIndexAfterKey(event.key, index, statuses.length) ?? -1];
    if (nextStatus !== undefined) {
      // The arrow keys would also move what is selected on the canvas.
      event.preventDefault();
      event.stopPropagation();
      chooseStatus(nextStatus);
      document.getElementById(`discussions-${nextStatus}-tab`)?.focus();
    }
  }
</script>

<div class="flex h-full min-h-0 flex-col" data-discussion-list>
  <div class="flex shrink-0 flex-col gap-2 border-b p-2">
    <div
      role="tablist"
      aria-label={discussionMessages.states}
      class="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5"
    >
      {#each statuses as status, index (status)}
        {@const isActive = discussions.status === status}
        <button
          type="button"
          role="tab"
          id="discussions-{status}-tab"
          aria-selected={isActive}
          aria-controls="discussions-list"
          tabindex={isActive ? 0 : -1}
          class="rounded-sm px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm"
          onclick={() => chooseStatus(status)}
          onkeydown={(event) => chooseStatusWithKeyboard(event, index)}
        >
          {discussionMessages[status]}
        </button>
      {/each}
    </div>
    {#if discussions.listedAnchor !== null}
      <div class="flex items-center justify-between gap-2 text-xs font-medium">
        <ObjectLabel discussedObject={describeObject(discussions.listedAnchor)} />
        <Button variant="ghost" size="xs" onclick={() => void discussions.listThreadsOf(null)}>
          {discussionMessages.allDiscussions}
        </Button>
      </div>
    {/if}
    {#if !canWrite}
      <p class="text-xs text-muted-foreground">{readOnlyReason}</p>
      {#if discussions.newThread.isUnsent}
        <!-- Its field can no longer be opened. -->
        <UnsentText text={discussions.newThread.text} />
      {/if}
    {/if}
    <div class="flex flex-wrap items-center justify-between gap-1">
      {#if canWrite}
        <Button
          variant="outline"
          size="sm"
          disabled={newThreadProblem !== null}
          aria-describedby={newThreadProblem === null ? undefined : "new-discussion-problem"}
          onclick={onNewThread}
        >
          <MessageSquarePlusIcon aria-hidden="true" />{discussionMessages.newDiscussion}
        </Button>
      {/if}
      <Button
        variant="ghost"
        size="sm"
        class="text-muted-foreground"
        disabled={!hasUnread || discussions.isMarkingAllRead}
        onclick={() => void discussions.markAllRead()}
      >
        <CheckCheckIcon aria-hidden="true" />{discussionMessages.markAllRead}
      </Button>
    </div>
    {#if canWrite && newThreadProblem !== null}
      <p id="new-discussion-problem" class="text-xs text-muted-foreground">{newThreadProblem}</p>
    {/if}
    {#if discussions.markAllReadProblem !== null}
      <ProblemLine
        problem={discussions.markAllReadProblem}
        onTryAgain={() => void discussions.markAllRead()}
      />
    {/if}
    {#if discussions.readProblem !== null}
      <ProblemLine problem={discussions.readProblem} onTryAgain={() => void discussions.load()} />
    {/if}
  </div>

  <div
    bind:this={scroller}
    role="tabpanel"
    id="discussions-list"
    aria-labelledby="discussions-{discussions.status}-tab"
    aria-busy={discussions.isReading || discussions.isReadingMore}
    class="min-h-0 flex-1 overflow-y-auto"
    onscroll={(event) => {
      scrollPlace = event.currentTarget.scrollTop;
      readMoreNearEnd();
    }}
  >
    {#if discussions.listedThreads.length > 0}
      <ul class="flex flex-col gap-0.5 p-2">
        {#each discussions.listedThreads as thread (thread.id)}
          <ThreadListRow
            {thread}
            discussedObject={describeObject(thread.anchor)}
            {now}
            onOpen={() => onOpenThread(thread.id)}
          />
        {/each}
      </ul>
    {:else}
      <div class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
        {#if discussions.list.kind === "failed"}
          <ProblemLine
            problem={discussions.list.problem}
            onTryAgain={() => void discussions.load()}
          />
        {:else if discussions.list.kind === "loading" || discussions.isReadingMore}
          <p role="status" class="text-sm text-muted-foreground">{discussionMessages.loading}</p>
        {:else if discussions.moreProblem === null}
          <MessageSquareIcon aria-hidden="true" class="size-6 text-muted-foreground" />
          <p class="text-sm text-muted-foreground">{emptyText}</p>
        {/if}
      </div>
    {/if}
    {#if discussions.moreProblem !== null}
      <div class="p-3">
        <ProblemLine
          problem={discussions.moreProblem}
          onTryAgain={() => void discussions.showMore(true)}
        />
      </div>
    {/if}
  </div>
</div>
