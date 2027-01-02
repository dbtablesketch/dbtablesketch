<!--
  The right panel's Discussions tab (DS-02): the list, one discussion, or the field for a new one. The
  Threads tab has it too, with the canvas threads (DS-12.5). It
  takes the state and what only the editor around it knows, so the design preview and the real editor
  share it. It reads when it opens and when the page becomes visible again (D4 of the
  discussions-panel plan).
-->
<script lang="ts">
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import { tick, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { discussionCommandMessages } from "#lib/i18n/discussion-command-messages.ts";
  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

  import {
    discussedObject,
    objectGoneSentence,
    type DescribeObject,
    type FindObject,
  } from "./discussion-object.ts";
  import { anchorNotFoundCode } from "./discussion-problem.ts";
  import { canWrite, type DiscussionReader, type DiscussionsEnd } from "./discussion-rights.ts";
  import type { DiscussionsState } from "./discussions-state.svelte.ts";
  import MessageField from "./message-field.svelte";
  import ObjectLabel from "./object-label.svelte";
  import { ThreadListPlace } from "./thread-list-place.svelte.ts";
  import ThreadList from "./thread-list.svelte";
  import type { ThreadState } from "./thread-state.svelte.ts";
  import type { ThreadWords } from "./thread-words.ts";
  import ThreadView from "./thread-view.svelte";
  import UnsentText from "./unsent-text.svelte";

  type Props = {
    discussions: DiscussionsState;
    words?: ThreadWords;
    /** Whether it has the canvas threads, which begin on the canvas and have a place there (D36). */
    isOfCanvasThreads?: boolean;
    reader: DiscussionReader;
    findObject: FindObject;
    now: Date;
    /** The unread discussions of the whole diagram, where that is known. */
    unreadCount?: number;
    /** Another number reads everything again: the diagram was opened anew, as after a long absence. */
    openCount?: number;
    /** Why nothing is read or written here any more. What shows stays. */
    end?: DiscussionsEnd | null;
    /** What a new discussion is about: the one selected object, else the diagram; null for several. */
    newThreadAnchor: () => DiscussionAnchor | null;
    onShowOnCanvas: (anchor: DiscussionAnchor, threadId: string) => void;
    /** Calls back once the page has a canvas, where an object can be chosen (DS-05.3). */
    whenCanvasShown?: (then: () => void) => void;
    /** Connects and frees the pin of a canvas thread (DS-13.3), in place of attaching a discussion. */
    onConnect?: (thread: ThreadState) => void;
    onDetach?: (thread: ThreadState) => void;
    onCopyLink: (threadId: string) => void;
  };

  let {
    discussions,
    words = discussionMessages,
    isOfCanvasThreads = false,
    reader,
    findObject,
    now,
    unreadCount = 0,
    openCount = 0,
    end = null,
    newThreadAnchor,
    onShowOnCanvas,
    whenCanvasShown,
    onConnect = whenCanvasShown && attachElsewhere,
    onDetach = whenCanvasShown && ((thread) => void discussions.attachMode.detach(thread)),
    onCopyLink,
  }: Props = $props();

  const newThreadFieldId = "discussion-new-message";
  const mayWrite = $derived(canWrite(reader));
  const readOnlyReason = $derived(end === null ? words.viewOnly : words.ended[end]);
  const describeObject: DescribeObject = (anchor, lastAnchorName) => {
    const described = discussedObject(anchor, findObject, lastAnchorName);
    return anchor.kind === "diagram" ? { ...described, name: words.wholeDiagram } : described;
  };

  /** The whole diagram in place of an object that the server does not have (DS-05.5). */
  const diagramOffer = $derived.by(() => {
    const { anchor, problem } = discussions.newThread;
    return problem?.code !== anchorNotFoundCode || anchor.kind === "diagram"
      ? null
      : {
          sentence: objectGoneSentence(anchor, findObject),
          label: discussionMessages.objectGone.discussDiagram,
          onAccept: () => void startThread(() => discussions.startThreadOfDiagram()),
        };
  });

  let panel = $state<HTMLElement | null>(null);
  /** Also which discussion was opened last, whose row gets the focus back. */
  const listPlace = new ThreadListPlace();

  $effect(() => {
    void openCount;
    if (end === null) {
      untrack(() => void discussions.load());
    }
  });

  // Asked for by a shortcut, a menu (DS-02.1) or a link (DS-02.5).
  $effect(() => {
    if (discussions.isFocusWanted) {
      discussions.isFocusWanted = false;
      void (discussions.shown.kind === "new-thread" ? focusNewThreadField() : focusAfterShown());
    }
  });

  function readWhenVisible() {
    if (document.visibilityState === "visible" && end === null) {
      void discussions.load();
    }
  }

  /** Moves the focus to what shows now, since what had it is gone from the page. */
  function focusShown() {
    if (discussions.shown.kind !== "list") {
      panel?.querySelector<HTMLElement>("[data-discussions-focus]")?.focus();
      return;
    }
    const row = document.getElementById(`discussion-row-${listPlace.keptThreadId}`);
    if (row === null) {
      document.getElementById(`discussions-${discussions.status}-tab`)?.focus();
      return;
    }
    // The list is at its old place. Only a row that went elsewhere, as after an answer, moves it.
    row.focus({ preventScroll: true });
    const rowBox = row.getBoundingClientRect();
    const listBox = document.getElementById("discussions-list")?.getBoundingClientRect();
    if (listBox && (rowBox.bottom <= listBox.top || rowBox.top >= listBox.bottom)) {
      row.scrollIntoView({ block: "nearest" });
    }
  }

  async function focusAfterShown() {
    await tick();
    focusShown();
  }

  function openThread(threadId: string) {
    void discussions.showThread(threadId);
    void focusAfterShown();
  }

  async function focusNewThreadField() {
    await tick();
    document.getElementById(newThreadFieldId)?.focus();
  }

  function openNewThread() {
    const anchor = newThreadAnchor();
    if (anchor !== null) {
      discussions.showNewThread(anchor);
      void focusNewThreadField();
    }
  }

  function goBack() {
    listPlace.keptThreadId = discussions.openThread?.id ?? listPlace.keptThreadId;
    discussions.showList();
    void focusAfterShown();
  }

  function attachElsewhere(thread: ThreadState) {
    whenCanvasShown?.(() => {
      // It may have been left before the canvas was there.
      if (discussions.openThread === thread) {
        discussions.attachMode.start(thread);
      }
    });
  }

  async function startThread(start: () => Promise<boolean>) {
    if ((await start()) && discussions.openThread !== null) {
      await focusAfterShown();
    }
  }
</script>

<svelte:document onvisibilitychange={readWhenVisible} />

<div bind:this={panel} class="h-full min-h-0" data-discussions-panel>
  {#if discussions.shown.kind === "list"}
    <ThreadList
      {discussions}
      {words}
      canWrite={mayWrite}
      {readOnlyReason}
      {describeObject}
      {now}
      {unreadCount}
      place={listPlace}
      onOpenThread={openThread}
      newThreadProblem={newThreadAnchor() === null ? discussionCommandMessages.selectOne : null}
      onNewThread={isOfCanvasThreads ? undefined : openNewThread}
    />
  {:else if discussions.shown.kind === "thread"}
    {@const { thread } = discussions.shown}
    {#key thread}
      <ThreadView
        {thread}
        {words}
        isPinned={isOfCanvasThreads}
        {reader}
        {readOnlyReason}
        isMarkingRead={end === null}
        isAnnouncing={thread !== discussions.threadBesidePin}
        accessEndedReason={end === "access_ended" ? readOnlyReason : null}
        {describeObject}
        {now}
        onBack={goBack}
        onShowOnCanvas={(anchor) => onShowOnCanvas(anchor, thread.id)}
        {onCopyLink}
        onAttachElsewhere={onConnect && (() => onConnect(thread))}
        onDetach={onDetach && (() => onDetach(thread))}
        onFocusShown={focusShown}
      />
    {/key}
  {:else}
    <div class="flex h-full flex-col overflow-y-auto" data-new-discussion>
      <div class="border-b p-2">
        <Button variant="ghost" size="sm" onclick={goBack} data-discussions-focus>
          <ArrowLeftIcon aria-hidden="true" />{discussionMessages.back}
        </Button>
      </div>
      <div class="flex flex-col gap-3 p-3">
        <h2 class="text-sm font-medium">{discussionMessages.newDiscussion}</h2>
        <div class="flex items-center gap-2 text-sm">
          <span class="shrink-0 text-muted-foreground">{discussionMessages.about}</span>
          <ObjectLabel discussedObject={describeObject(discussions.newThread.anchor)} />
        </div>
        {#if mayWrite}
          <MessageField
            draft={discussions.newThread}
            fieldId={newThreadFieldId}
            label={discussionMessages.fields.newThread}
            offer={diagramOffer}
            onSend={() => void startThread(() => discussions.startThread())}
            onLeaveEmpty={goBack}
          />
        {:else}
          <p class="text-xs text-muted-foreground">{readOnlyReason}</p>
          {#if discussions.newThread.isUnsent}
            <UnsentText text={discussions.newThread.text} />
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</div>
