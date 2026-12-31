<!--
  One discussion: what it is about, Resolve or Reopen, its messages from the newest page on, and the
  field for an answer. Somebody who may only read has the messages alone (DS-06.6). The bubble beside a
  pin on the canvas has it too (DS-12.2), with Close in place of Back and all of its head in one line.
-->
<script lang="ts">
  import ArrowDownIcon from "@lucide/svelte/icons/arrow-down";
  import ArrowLeftIcon from "@lucide/svelte/icons/arrow-left";
  import EllipsisIcon from "@lucide/svelte/icons/ellipsis";
  import LinkIcon from "@lucide/svelte/icons/link";
  import LocateIcon from "@lucide/svelte/icons/locate";
  import XIcon from "@lucide/svelte/icons/x";
  import { onDestroy, tick, untrack } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import * as DropdownMenu from "@dbtablesketch/ui/components/ui/dropdown-menu/index.js";

  import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
  import type { DiscussionAnchor, DiscussionMessage } from "#lib/server-api/discussions-client.ts";

  import DeleteDiscussionDialog from "./delete-discussion-dialog.svelte";
  import type { DescribeObject } from "./discussion-object.ts";
  import {
    canChangeMessage,
    canDeleteMessage,
    canDeleteThread,
    canWrite,
    type DiscussionReader,
  } from "./discussion-rights.ts";
  import MessageField from "./message-field.svelte";
  import MessageText from "./message-text/message-text.svelte";
  import { readMessage } from "./message-text/read-message.ts";
  import MessageTime from "./message-time.svelte";
  import MessageView from "./message-view.svelte";
  import ObjectLabel from "./object-label.svelte";
  import ProblemLine from "./problem-line.svelte";
  import { MessageAnnouncer } from "./message-announcer.ts";
  import { isAtEnd, isWritingIn, noteMessagePlaces } from "./message-places.ts";
  import { whenSeen } from "./seen-messages.ts";
  import type { ThreadState } from "./thread-state.svelte.ts";
  import type { ThreadWords } from "./thread-words.ts";
  import UnsentText from "./unsent-text.svelte";

  type Props = {
    thread: ThreadState;
    words?: ThreadWords;
    /** Where it is: the panel, or the bubble, which is beside its pin already. */
    frame?: "panel" | "bubble";
    /** Whether it has a place on the canvas whatever it is about, as a canvas thread. */
    isPinned?: boolean;
    reader: DiscussionReader;
    /** What stands in place of the field for somebody who may not write. */
    readOnlyReason: string;
    /** Whether what is seen is marked as read; not once the access or the session ended. */
    isMarkingRead: boolean;
    /** Whether a screen reader hears of new messages here, and not where the thread is open too. */
    isAnnouncing?: boolean;
    /** What a thread that is not there says once the diagram is out of reach, else null. */
    accessEndedReason: string | null;
    describeObject: DescribeObject;
    now: Date;
    /** Back to the list, or closes the bubble. */
    onBack: () => void;
    onShowOnCanvas: (anchor: DiscussionAnchor) => void;
    onCopyLink: (threadId: string) => void;
    /** Lets the person choose what the thread is to be about (DS-05.3); not offered without it. */
    onAttachElsewhere?: () => void;
    /** Puts the thread on the whole diagram; not offered without it. */
    onDetach?: () => void;
    /** Whether its menu is to be open, as after a right-click on its pin. */
    isMenuWanted?: boolean;
    /** The menu was opened then, or there is none. */
    onMenuShown?: () => void;
    /** Puts the focus on what the panel shows after this thread is gone from it. */
    onFocusShown: () => void;
    /** The name of the button that closes the bubble. */
    closeLabel?: string;
  };

  let {
    thread,
    words = discussionMessages,
    frame = "panel",
    isPinned = false,
    reader,
    readOnlyReason,
    isMarkingRead,
    isAnnouncing = true,
    accessEndedReason,
    describeObject,
    now,
    onBack,
    onShowOnCanvas,
    onCopyLink,
    onAttachElsewhere,
    onDetach,
    isMenuWanted = false,
    onMenuShown,
    onFocusShown,
    closeLabel = discussionMessages.back,
  }: Props = $props();

  const view = $derived(thread.view);
  const isInBubble = $derived(frame === "bubble");
  const mayWrite = $derived(canWrite(reader));
  const discussedObject = $derived(
    thread.thread === null
      ? null
      : describeObject(thread.thread.anchor, thread.thread.lastAnchorName),
  );

  const goneReason = $derived(
    accessEndedReason ??
      (view.kind === "gone" && view.deletedBy !== undefined
        ? words.threadDeleted(view.deletedBy)
        : words.gone),
  );
  const isAnswerKept = $derived(view.kind === "gone" && view.isAnswerKept === true);
  const hasAnswerField = $derived(mayWrite && (view.kind === "ready" || isAnswerKept));

  /** What was typed and has no field here any more. */
  const textsWithoutField = $derived.by(() => {
    const drafts = thread.changesOutOfView.map(({ draft }) => draft);
    if (!mayWrite) {
      for (const message of thread.messages) {
        const change = message.text === null ? null : thread.changeOf(message.id);
        if (change?.isUnsent) {
          drafts.push(change);
        }
      }
    }
    if ((!mayWrite || view.kind === "gone") && !hasAnswerField && thread.answer.isUnsent) {
      drafts.push(thread.answer);
    }
    return drafts.map((draft) => draft.text);
  });

  let scroller = $state<HTMLElement | null>(null);
  let hasShownNewest = false;

  const newestNumber = $derived(thread.messages.at(-1)?.number ?? 0);
  /** Whether the end was in view last, which new messages and a growing field do not change. */
  let isFollowingEnd = true;
  /** The number of the newest message when the end was in view last. */
  let reachedNumber = $state(0);
  const hasNewBelow = $derived(newestNumber > reachedNumber);

  function noteWhetherAtEnd() {
    if (scroller) {
      isFollowingEnd = isAtEnd(scroller);
      if (isFollowingEnd) {
        reachedNumber = untrack(() => newestNumber);
      }
    }
  }

  function scrollToNewest() {
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
      noteWhetherAtEnd();
    }
  }

  // At its end the list follows new messages. Elsewhere, and while a message in it is being changed,
  // what is in view stays where it is, whatever happens above or below (RT-03.4).
  $effect.pre(() => {
    void view;
    const list = untrack(() => scroller);
    if (list === null) {
      return;
    }
    const isFollowing = isAtEnd(list) && !isWritingIn(list);
    const putBack = noteMessagePlaces(list);
    void tick().then(() => {
      if (isFollowing) {
        scrollToNewest();
      } else {
        putBack();
        noteWhetherAtEnd();
      }
    });
  });

  // The field below grows with its text, which must not hide the end.
  $effect(() => {
    if (scroller) {
      const observer = new ResizeObserver(() => {
        if (isFollowingEnd) {
          scrollToNewest();
        }
      });
      observer.observe(scroller);
      return () => observer.disconnect();
    }
  });

  function showNewMessages() {
    scrollToNewest();
    // The button is gone, and the focus with it.
    scroller?.focus({ preventScroll: true });
  }

  let threadElement = $state<HTMLElement | null>(null);

  // With the thread or the right to write, what has the focus may go from the page.
  $effect.pre(() => {
    if (view.kind === "ready" && mayWrite) {
      return;
    }
    if (untrack(() => threadElement)?.contains(document.activeElement)) {
      void tick().then(() => {
        if (document.activeElement === document.body) {
          onFocusShown();
        }
      });
    }
  });

  // It opens at the newest message.
  $effect(() => {
    if (view.kind === "ready" && scroller && !hasShownNewest) {
      hasShownNewest = true;
      scrollToNewest();
    }
  });

  $effect(() => {
    if (thread.sendingMessage !== null) {
      scrollToNewest();
    }
  });

  /**
   * Anew after every reading, also one that brought nothing: a mark that did not get through goes out
   * again then.
   */
  const newestMessage = $derived(isMarkingRead ? thread.messages.at(-1) : undefined);

  const markReadWhenSeen = (message: DiscussionMessage) =>
    whenSeen(() => void thread.markRead(message));

  /** What a screen reader hears of messages that came in while the thread is open (DS-02.7). */
  let announcement = $state.raw({ text: "" });
  const announcer = new MessageAnnouncer((text) => {
    if (isAnnouncing) {
      announcement = { text };
    }
  });
  onDestroy(() => announcer.stop());

  $effect(() => {
    if (view.kind === "ready") {
      announcer.take(view.messages, reader.userId);
    }
  });

  async function showOlder() {
    if (thread.isReadingOlder) {
      return;
    }
    await thread.showOlder();
    await tick();
    if (view.kind === "ready" && view.olderCursor === null) {
      // The button is gone, and the focus with it.
      scroller?.focus({ preventScroll: true });
    }
  }

  /** Resolve becomes Undo and then Reopen in one button, which keeps the focus meanwhile. */
  function changeStatus() {
    if (thread.isChangingStatus) {
      return;
    }
    if (view.kind === "ready" && view.thread.status === "open") {
      void thread.resolve();
    } else {
      void thread.reopen();
    }
  }

  const statusLabel = $derived(
    view.kind === "ready" && view.thread.status === "open"
      ? discussionMessages.resolve
      : thread.undoOffer.isOpen
        ? discussionMessages.undo
        : discussionMessages.reopen,
  );

  /** Without a choice in it there is no menu. */
  const hasThreadMenu = $derived(
    mayWrite && (onAttachElsewhere !== undefined || canDeleteThread(reader, view)),
  );

  let isMenuOpen = $state(false);
  $effect(() => {
    // Before the thread is read it is not known what the menu has.
    if (isMenuWanted && view.kind !== "loading") {
      isMenuOpen = view.kind === "ready" && hasThreadMenu;
      onMenuShown?.();
    }
  });

  let isDeleteOpen = $state(false);
  /** The message to delete, null for the whole discussion. */
  let messageToDelete = $state.raw<DiscussionMessage | null>(null);
  /** A problem of an earlier try says nothing about this one. */
  let hasTriedToDelete = $state(false);

  function askToDelete(message: DiscussionMessage | null) {
    messageToDelete = message;
    hasTriedToDelete = false;
    isDeleteOpen = true;
  }

  async function deleteAsked() {
    hasTriedToDelete = true;
    const isDeleted =
      messageToDelete === null
        ? await thread.deleteThread()
        : await thread.deleteMessage(messageToDelete);
    if (isDeleted) {
      isDeleteOpen = false;
      // With the whole thread this view is gone too, and the dialog gives no focus back.
      await tick();
      onFocusShown();
    }
  }

  let threadMenuButton = $state<HTMLElement | null>(null);
  /** The focus goes to the canvas then, and not back to the menu's button. */
  let isLeavingForCanvas = false;

  /** Back to the menu the question came from, unless that is gone with what was deleted. */
  function focusAfterQuestion() {
    const menuButton =
      messageToDelete === null
        ? threadMenuButton
        : scroller?.querySelector<HTMLElement>(
            `[data-discussion-message="${messageToDelete.id}"] [data-message-menu]`,
          );
    if (menuButton?.isConnected) {
      menuButton.focus();
    } else {
      onFocusShown();
    }
  }
</script>

{#snippet statusButton()}
  <Button
    variant="outline"
    size="sm"
    class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
    aria-disabled={thread.isChangingStatus}
    onclick={changeStatus}
  >
    {statusLabel}
  </Button>
{/snippet}

<div
  bind:this={threadElement}
  class="relative flex h-full min-h-0 flex-col"
  data-discussion-thread={thread.id}
>
  <!-- On the page from the start, since only a change of it is read out. -->
  <div class="sr-only" role="status" data-thread-announcement>
    <!-- Anew each time, or the same words a second time would not be read out. -->
    {#key announcement}<p>{announcement.text}</p>{/key}
  </div>
  <div class="flex shrink-0 flex-col gap-1.5 border-b p-2">
    <div class="flex items-center gap-0.5">
      {#if isInBubble}
        <div class="mr-auto min-w-0 pl-1 text-sm font-medium">
          {#if view.kind === "ready" && discussedObject !== null}
            <h2 class="min-w-0"><ObjectLabel {discussedObject} /></h2>
          {/if}
        </div>
        {#if view.kind === "ready" && mayWrite}
          {@render statusButton()}
        {/if}
      {:else}
        <Button variant="ghost" size="sm" class="mr-auto" onclick={onBack} data-discussions-focus>
          <ArrowLeftIcon aria-hidden="true" />{discussionMessages.back}
        </Button>
      {/if}
      {#if view.kind === "ready"}
        {@const { anchor } = view.thread}
        {#if !isInBubble && (isPinned || anchor.kind !== "diagram")}
          {@const reason = isPinned ? null : (discussedObject?.notOnCanvasReason ?? null)}
          <!-- Never `disabled`: the keyboard reaches it too, to hear why it does nothing. -->
          <Button
            variant="ghost"
            size="icon-sm"
            class="text-muted-foreground aria-disabled:opacity-50"
            title={reason ?? discussionMessages.showOnCanvas}
            aria-label={discussionMessages.showOnCanvas}
            aria-disabled={reason !== null}
            aria-describedby={reason === null ? undefined : "discussion-not-on-canvas"}
            onclick={() => {
              if (reason === null) {
                onShowOnCanvas(anchor);
              }
            }}
          >
            <LocateIcon aria-hidden="true" />
          </Button>
          {#if reason !== null}
            <span id="discussion-not-on-canvas" class="sr-only">{reason}</span>
          {/if}
        {/if}
        <Button
          variant="ghost"
          size="icon-sm"
          class="text-muted-foreground"
          title={discussionMessages.copyLink}
          aria-label={discussionMessages.copyLink}
          onclick={() => onCopyLink(thread.id)}
        >
          <LinkIcon aria-hidden="true" />
        </Button>
        {#if hasThreadMenu}
          <DropdownMenu.Root bind:open={isMenuOpen}>
            <DropdownMenu.Trigger>
              {#snippet child({ props })}
                <Button
                  {...props}
                  bind:ref={threadMenuButton}
                  variant="ghost"
                  size="icon-sm"
                  class="text-muted-foreground"
                  aria-label={words.threadActions}
                  data-thread-menu
                >
                  <EllipsisIcon aria-hidden="true" />
                </Button>
              {/snippet}
            </DropdownMenu.Trigger>
            <DropdownMenu.Content
              align="end"
              class="w-56"
              onCloseAutoFocus={(event) => {
                if (isLeavingForCanvas) {
                  event.preventDefault();
                  isLeavingForCanvas = false;
                }
              }}
            >
              {#if onAttachElsewhere}
                <DropdownMenu.Item
                  disabled={thread.isAttaching}
                  onSelect={() => {
                    isLeavingForCanvas = true;
                    onAttachElsewhere();
                  }}
                >
                  {words.attaching.attachElsewhere}
                </DropdownMenu.Item>
              {/if}
              {#if onDetach && anchor.kind !== "diagram"}
                <DropdownMenu.Item disabled={thread.isAttaching} onSelect={onDetach}>
                  {words.attaching.detach}
                </DropdownMenu.Item>
              {/if}
              {#if canDeleteThread(reader, view)}
                {#if onAttachElsewhere}
                  <DropdownMenu.Separator />
                {/if}
                <DropdownMenu.Item variant="destructive" onSelect={() => askToDelete(null)}>
                  {words.deleteThread}
                </DropdownMenu.Item>
              {/if}
            </DropdownMenu.Content>
          </DropdownMenu.Root>
        {/if}
      {/if}
      {#if isInBubble}
        <Button
          variant="ghost"
          size="icon-sm"
          class="shrink-0 text-muted-foreground"
          title={closeLabel}
          aria-label={closeLabel}
          onclick={onBack}
          data-discussions-focus
        >
          <XIcon aria-hidden="true" />
        </Button>
      {/if}
    </div>
    {#if view.kind === "ready" && discussedObject !== null}
      {#if !isInBubble}
        <div class="flex min-h-7 items-center justify-between gap-2 pl-2.5 text-sm font-medium">
          <h2 class="min-w-0"><ObjectLabel {discussedObject} /></h2>
          {#if mayWrite}
            {@render statusButton()}
          {/if}
        </div>
      {/if}
      {#if view.thread.status === "resolved"}
        <p
          class="text-xs wrap-anywhere text-muted-foreground {isInBubble ? 'pl-1' : 'pl-2.5'}"
          data-resolved-by
        >
          {discussionMessages.resolvedBy(
            view.thread.resolvedBy?.name ?? discussionMessages.deletedAccount,
          )}
          {#if view.thread.resolvedAt !== null}
            · <MessageTime at={view.thread.resolvedAt} {now} />
          {/if}
        </p>
      {/if}
      {#if thread.statusProblem !== null}
        <ProblemLine problem={thread.statusProblem} />
      {/if}
      {#if thread.readProblem !== null}
        <ProblemLine problem={thread.readProblem} onTryAgain={() => void thread.load()} />
      {/if}
    {/if}
  </div>

  {#if view.kind === "ready"}
    <!-- It scrolls, so the keyboard has to reach it. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={scroller}
      role="group"
      aria-label={discussionMessages.messages}
      tabindex="0"
      onscroll={noteWhetherAtEnd}
      class="min-h-0 flex-1 overflow-y-auto [overflow-anchor:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      {#if view.olderCursor !== null}
        <div class="flex flex-col items-center gap-1 px-3 pt-2">
          <Button
            variant="outline"
            size="xs"
            class="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            aria-disabled={thread.isReadingOlder}
            onclick={() => void showOlder()}
          >
            {discussionMessages.olderMessages}
          </Button>
          {#if thread.olderProblem !== null}
            <ProblemLine problem={thread.olderProblem} />
          {/if}
        </div>
      {/if}
      <ul class="divide-y">
        {#each view.messages as message (message.id)}
          <MessageView
            {message}
            {now}
            readerId={reader.userId}
            onSeen={isMarkingRead && thread.isToSeeAgain(message, reader.userId)
              ? () => void thread.markSeenAgain(message)
              : undefined}
            change={mayWrite ? thread.changeOf(message.id) : null}
            onStartChange={canChangeMessage(reader, message)
              ? () => thread.startChange(message)
              : undefined}
            onDelete={canDeleteMessage(reader, message) ? () => askToDelete(message) : undefined}
            onSaveChange={() => thread.saveChange(message.id)}
            onCancelChange={() => thread.cancelChange(message.id)}
          />
        {/each}
        {#if thread.sendingMessage !== null}
          <li class="flex flex-col gap-1 px-3 py-2.5 opacity-70" data-sending-message>
            <p role="status" class="text-xs text-muted-foreground">{discussionMessages.sending}</p>
            <MessageText
              nodes={readMessage(
                thread.sendingMessage.text,
                thread.sendingMessage.mentions,
                reader.userId,
              )}
            />
          </li>
        {/if}
      </ul>
      {#if newestMessage}
        <!-- The end of the newest message, which takes no space of its own. -->
        <div aria-hidden="true" class="-mt-px h-px" {@attach markReadWhenSeen(newestMessage)}></div>
      {/if}
    </div>
    {#if hasNewBelow}
      <!-- Over the end of the messages, whose list keeps its height. -->
      <div class="relative h-0 shrink-0">
        <Button
          variant="secondary"
          size="xs"
          class="absolute bottom-2 left-1/2 -translate-x-1/2 border shadow-md"
          onclick={showNewMessages}
        >
          <ArrowDownIcon aria-hidden="true" />{discussionMessages.newMessages}
        </Button>
      </div>
    {/if}
  {:else}
    <!-- With text left in the field the sentence stands right above it. -->
    <div
      class="flex min-h-0 flex-1 flex-col items-center gap-2 p-6 text-center {isAnswerKept
        ? 'justify-end'
        : 'justify-center'}"
    >
      {#if view.kind === "loading"}
        <p role="status" class="text-sm text-muted-foreground">
          {words.loadingThread}
        </p>
      {:else if view.kind === "failed"}
        <ProblemLine problem={view.problem} onTryAgain={() => void thread.load()} />
      {:else}
        <!-- An alert is heard while somebody is writing. -->
        <p role={isAnswerKept ? "alert" : "status"} class="text-sm text-muted-foreground">
          {goneReason}
        </p>
      {/if}
    </div>
  {/if}

  {#if textsWithoutField.length > 0}
    <div class="flex max-h-1/2 shrink-0 flex-col gap-2 overflow-y-auto border-t p-2">
      {#each textsWithoutField as text, index (index)}
        <UnsentText {text} />
      {/each}
    </div>
  {/if}
  {#if view.kind === "ready" || hasAnswerField}
    <div class="shrink-0 border-t p-2">
      {#if hasAnswerField}
        <!-- One field before and after the discussion is deleted, so what is being typed goes on. -->
        <MessageField
          draft={thread.answer}
          fieldId={isInBubble ? "bubble-answer" : "discussion-answer"}
          label={discussionMessages.fields.answer}
          hint={thread.thread?.status === "resolved" ? words.answerReopens : null}
          isSentTextShownElsewhere={view.kind === "ready"}
          isEnded={isAnswerKept}
          onSend={() => void thread.send()}
          onLeaveEmpty={onBack}
        />
      {:else}
        <p class="text-xs text-muted-foreground">{readOnlyReason}</p>
      {/if}
    </div>
  {/if}
</div>

<DeleteDiscussionDialog
  isOpen={isDeleteOpen}
  words={words.deleteDialog}
  kind={messageToDelete === null ? "thread" : "message"}
  isDeleting={thread.isDeleting}
  problem={hasTriedToDelete ? thread.deleteProblem : null}
  onDelete={() => void deleteAsked()}
  onClose={() => (isDeleteOpen = false)}
  onReturnFocus={focusAfterQuestion}
/>
