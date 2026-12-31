<!--
  The list of discussions (DS-02.3): Open and Resolved, New discussion and Mark all as read. Only the rows
  in view and a few around them are in the page (DS-02.6), each at its own place in a list that has its
  whole height.
-->
<script lang="ts">
  import CheckCheckIcon from "@lucide/svelte/icons/check-check";
  import MessageSquareIcon from "@lucide/svelte/icons/message-square";
  import MessageSquarePlusIcon from "@lucide/svelte/icons/message-square-plus";
  import { flushSync, onDestroy, onMount, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { tabIndexAfterKey } from "#lib/components/tab-keys.ts";
  import { windowWithKeptRow } from "#lib/features/shell/window-with-kept-row.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionStatus } from "#lib/server-api/discussions-client.ts";

  import type { DescribeObject } from "./discussion-object.ts";
  import type { DiscussionsState } from "./discussions-state.svelte.ts";
  import ObjectLabel from "./object-label.svelte";
  import ProblemLine from "./problem-line.svelte";
  import type { ThreadListPlace } from "./thread-list-place.svelte.ts";
  import ThreadListRow from "./thread-list-row.svelte";
  import { threadListHeight, threadListPadding } from "./thread-list-window.ts";
  import type { ThreadWords } from "./thread-words.ts";
  import UnsentText from "./unsent-text.svelte";

  type Props = {
    discussions: DiscussionsState;
    words: ThreadWords;
    canWrite: boolean;
    /** What it says to somebody who may not write. */
    readOnlyReason: string;
    describeObject: DescribeObject;
    now: Date;
    /** The unread discussions of the whole diagram, also those that are not listed here. */
    unreadCount: number;
    /** Where the list was scrolled to, which outlives it (DS-02.3). */
    place: ThreadListPlace;
    onOpenThread: (threadId: string) => void;
    /** Why no new discussion can be started now, null when one can. */
    newThreadProblem: string | null;
    /** Not offered without it: a canvas thread begins on the canvas. */
    onNewThread?: () => void;
  };

  let {
    discussions,
    words,
    canWrite,
    readOnlyReason,
    describeObject,
    now,
    unreadCount,
    place,
    onOpenThread,
    newThreadProblem,
    onNewThread,
  }: Props = $props();

  const statuses: DiscussionStatus[] = ["open", "resolved"];
  const emptyText = $derived(
    discussions.listedObject !== null
      ? discussionMessages.noneHere
      : discussions.status === "open"
        ? words.noOpen
        : words.noResolved,
  );
  const hasUnread = $derived(
    unreadCount > 0 || discussions.listedThreads.some((thread) => thread.isUnread),
  );

  /** The button is never `disabled`, which would take the focus from it (DS-02.7). */
  const isMarkingOffered = $derived(hasUnread && !discussions.isMarkingAllRead);

  function markAllRead() {
    if (isMarkingOffered) {
      void discussions.markAllRead();
    }
  }

  let scroller = $state<HTMLElement | null>(null);
  let rowList = $state<HTMLUListElement | null>(null);

  const threadIds = $derived(discussions.listedThreads.map((thread) => thread.id));
  const offsets = $derived(place.offsetsOf(threadIds));
  const listWindow = $derived(
    windowWithKeptRow({
      offsets,
      viewTop: Math.max(0, place.scrollTop - threadListPadding),
      viewHeight: place.viewHeight,
      keptPosition: place.keptThreadId === null ? -1 : threadIds.indexOf(place.keptThreadId),
    }),
  );
  const hasMore = $derived(
    discussions.list.kind === "ready" && discussions.list.nextCursor !== null,
  );

  onMount(() => {
    if (scroller) {
      place.viewHeight = scroller.clientHeight;
      scroller.scrollTop = place.scrollTop;
      place.scrollTop = scroller.scrollTop;
    }
  });

  // The next page is read before the end comes into view, also where the threads do not fill the
  // panel. A hidden panel has no height: it would read page after page.
  $effect(() => {
    if (
      hasMore &&
      listWindow.isNearEnd &&
      place.viewHeight > 0 &&
      !discussions.isReading &&
      !discussions.isReadingMore
    ) {
      untrack(() => void discussions.showMore());
    }
  });

  /** Measures the drawn rows. The first one in view stays where it is on the screen. */
  function measureRows() {
    if (!scroller || !rowList) {
      return;
    }
    const width = rowList.clientWidth;
    if (width === 0) {
      return;
    }
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read at once, and never changed after
    const heights = new Map<string, number>();
    for (const row of rowList.children) {
      const { discussionRow: threadId } = (row as HTMLElement).dataset;
      if (threadId !== undefined) {
        heights.set(threadId, row.getBoundingClientRect().height);
      }
    }
    const moved = place.takeHeights(heights, threadIds, place.takeWidth(width));
    if (moved !== 0) {
      // The list has to have its new height before it can be scrolled there.
      flushSync();
      scroller.scrollTop += moved;
      place.scrollTop = scroller.scrollTop;
    }
  }

  const sizeObserver =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(() => {
          place.viewHeight = scroller?.clientHeight ?? 0;
          measureRows();
        });
  onDestroy(() => sizeObserver?.disconnect());

  function observed(element: HTMLElement) {
    sizeObserver?.observe(element);
    return () => sizeObserver?.unobserve(element);
  }

  /** Remembers the row the keyboard is at, which then stays in the page when it is scrolled away. */
  function keepFocusedRow(event: FocusEvent) {
    const row =
      event.target instanceof Element ? event.target.closest("[data-discussion-row]") : null;
    if (row instanceof HTMLElement) {
      place.keptThreadId = row.dataset.discussionRow ?? null;
    }
  }

  function chooseStatus(status: DiscussionStatus) {
    if (scroller) {
      scroller.scrollTop = 0;
    }
    place.scrollTop = 0;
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
      aria-label={words.states}
      class="grid grid-cols-2 gap-1 rounded-md bg-muted p-0.5"
    >
      {#each statuses as status, index (status)}
        {@const isActive = discussions.status === status}
        <button
          type="button"
          role="tab"
          id="discussions-{status}-tab"
          data-discussions-focus={isActive ? "" : undefined}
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
    {#if discussions.listedObject !== null}
      <div class="flex items-center justify-between gap-2 text-xs font-medium">
        <ObjectLabel
          discussedObject={describeObject(
            discussions.listedObject,
            // All of them are about it.
            discussions.listedThreads[0]?.lastAnchorName,
          )}
        />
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
      {#if canWrite && onNewThread}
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
        class="text-muted-foreground aria-disabled:pointer-events-none aria-disabled:opacity-50"
        aria-disabled={!isMarkingOffered}
        onclick={markAllRead}
      >
        <CheckCheckIcon aria-hidden="true" />{discussionMessages.markAllRead}
      </Button>
    </div>
    {#if canWrite && onNewThread && newThreadProblem !== null}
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
    class="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]"
    onscroll={(event) => (place.scrollTop = event.currentTarget.scrollTop)}
    {@attach observed}
  >
    {#if discussions.listedThreads.length > 0}
      <ul
        bind:this={rowList}
        class="relative"
        style:height="{threadListHeight(offsets)}px"
        onfocusin={keepFocusedRow}
        {@attach observed}
      >
        {#each listWindow.positions as position (threadIds[position])}
          {@const thread = discussions.listedThreads[position]!}
          <ThreadListRow
            class="absolute inset-x-2"
            style="top: {threadListPadding + offsets[position]!}px"
            aria-posinset={position + 1}
            aria-setsize={hasMore ? -1 : threadIds.length}
            {@attach observed}
            {thread}
            discussedObject={describeObject(thread.anchor, thread.lastAnchorName)}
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
          <p role="status" class="text-sm text-muted-foreground">{words.loading}</p>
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
