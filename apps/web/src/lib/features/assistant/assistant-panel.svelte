<!-- The right panel's AI tab (AI-01.7): the messages, and below them the field, the consent or why nothing
  can be asked. It takes the chat and what only the editor around it knows, so the design preview and the
  real editor share it. -->
<script lang="ts">
  import { flushSync, tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import { assistantMessages } from "#lib/i18n/assistant-messages.ts";

  import { answerCards, needsAnswerCards } from "./answer-cards-loading.svelte.ts";
  import { isNewChatCommand, writtenAnswer, type AssistantChat } from "./assistant-chat.ts";
  import AssistantConsent from "./assistant-consent.svelte";
  import AssistantField from "./assistant-field.svelte";
  import AssistantMessage from "./assistant-message.svelte";
  import type { AssistantOpening } from "./assistant-opening.svelte.ts";
  import { nextWaitingCount } from "./earlier-messages.ts";
  import type { FindingActions } from "./finding-list.svelte";
  import { TableNames, type NamedGroup, type NamedTable } from "./named-table.ts";
  import { draftWithQuickAction, wholeMessageOf } from "./quick-action-texts.ts";
  import type { ChosenQuickAction } from "./quick-actions.ts";
  import QuickActions from "./quick-actions.svelte";

  type Props = {
    chat: AssistantChat;
    /** The diagram's tables, which an answer can name (AI-06.6). */
    tables: readonly NamedTable[];
    /** Its groups, which an answer can offer to arrange (AI-06.7). */
    groups: readonly NamedGroup[];
    onLocateTable: (tableId: string) => void;
    /** What opened the panel, which can want the focus in it, or a quick action done. */
    opening: AssistantOpening;
    /** The section of the person's settings with their own key (AI-13.1), where there is one. */
    keySettingsAddress?: string;
  };

  let { chat, tables, groups, onLocateTable, opening, keySettingsAddress }: Props = $props();

  /** This near to the end the list follows the answer that is written. */
  const nearEndPixels = 24;
  /** The newest messages are always laid out; those before them only in view (`skipped-out-of-view.ts`). */
  const newestMessageCount = 10;

  const tableNames = $derived(new TableNames(tables));
  const isAnswering = $derived(writtenAnswer(chat.messages) !== null);
  const limitReason = $derived(
    chat.messagesLeft === 0 ? assistantMessages.limitReached(chat.limitEndsAt) : null,
  );
  const canAsk = $derived(
    !isAnswering && chat.closedReason === null && chat.consent === "given" && limitReason === null,
  );

  let field = $state<ReturnType<typeof AssistantField> | null>(null);
  let consent = $state<ReturnType<typeof AssistantConsent> | null>(null);
  let messageArea = $state<HTMLElement | null>(null);
  let messageContents = $state<HTMLElement | null>(null);
  /** Whether the end was in view, so that it stays there while the messages grow. */
  let isFollowingEnd = true;
  let lastScrollTop = 0;
  let lastPixelsToEnd = 0;

  $effect(() => {
    if (messageArea === null || messageContents === null) {
      return;
    }
    // Whatever grows: a text, a suggestion, a new message, or the field, which takes room from them.
    const sizeObserver = new ResizeObserver(keepEndInView);
    sizeObserver.observe(messageArea);
    sizeObserver.observe(messageContents);
    return () => sizeObserver.disconnect();
  });

  function keepEndInView() {
    if (messageArea === null) {
      return;
    }
    if (isFollowingEnd) {
      messageArea.scrollTop = messageArea.scrollHeight;
      // Its own event can come together with a step up by the person, who is compared with this place.
      lastScrollTop = messageArea.scrollTop;
    }
    lastPixelsToEnd = pixelsToEndOf(messageArea);
  }

  const pixelsToEndOf = ({ scrollHeight, scrollTop, clientHeight }: HTMLElement) =>
    scrollHeight - scrollTop - clientHeight;

  /** The oldest messages that are not drawn yet. */
  let waitingCount = $state(untrack(() => nextWaitingCount(chat.messages, chat.messages.length)));
  /** The newest one always shows, also when the chat became another one meanwhile. */
  const hiddenCount = $derived(Math.min(waitingCount, Math.max(0, chat.messages.length - 1)));
  const drawnMessageIds = new SvelteSet<string>();
  const isOldestDrawn = $derived(
    chat.messages.length === 0 || drawnMessageIds.has(chat.messages[hiddenCount]!.id),
  );
  const isDrawingEarlier = $derived(hiddenCount > 0 || !isOldestDrawn);

  $effect(() => {
    if (hiddenCount === 0 || !isOldestDrawn) {
      return;
    }
    const nextFrame = requestAnimationFrame(() =>
      growAbove(() => (waitingCount = nextWaitingCount(chat.messages, hiddenCount))),
    );
    return () => cancelAnimationFrame(nextFrame);
  });

  /** What is drawn later is above all that was drawn, so what the person reads keeps its place. */
  function growAbove(change: () => void) {
    // The browser keeps it by itself, but for the very top, and not every browser does.
    const isKeptByBrowser =
      CSS.supports("overflow-anchor", "auto") && (messageArea?.scrollTop ?? 0) > 0;
    if (messageArea === null || messageContents === null || isFollowingEnd || isKeptByBrowser) {
      change();
      return;
    }
    const bottomBefore = messageContents.getBoundingClientRect().bottom;
    change();
    flushSync();
    messageArea.scrollTop += messageContents.getBoundingClientRect().bottom - bottomBefore;
  }

  function noticeScrolling() {
    if (messageArea !== null) {
      const { scrollTop } = messageArea;
      const pixelsToEnd = pixelsToEndOf(messageArea);
      if (pixelsToEnd <= 1) {
        isFollowingEnd = true;
      } else if (scrollTop < lastScrollTop) {
        // However little: whoever begins to read further up is not taken back to the end.
        isFollowingEnd = false;
      } else if (pixelsToEnd < lastPixelsToEnd && pixelsToEnd <= nearEndPixels) {
        // Nearer, and not only moved down by what came above.
        isFollowingEnd = true;
      }
      lastScrollTop = scrollTop;
      lastPixelsToEnd = pixelsToEnd;
    }
  }

  function followEnd() {
    isFollowingEnd = true;
    keepEndInView();
  }

  // Only that an answer began and how it ended is read out, and nothing of a chat that was there.
  let announcement = $state("");
  let announcedAnswerId: string | null = null;
  /** Whether the person ended the answer, which then can be gone: the one before Ask again is back. */
  let isStopped = false;
  $effect(() => {
    const answerId = writtenAnswer(chat.messages)?.id ?? null;
    if (answerId !== announcedAnswerId) {
      const announcedId = answerId ?? announcedAnswerId;
      const answer = chat.messages.find((message) => message.id === announcedId);
      // One of which nothing came is not in the chat any more.
      const goneStatus = isStopped ? "stopped" : "failed";
      const status = answer?.author === "assistant" ? answer.status : goneStatus;
      announcement = assistantMessages.announcements[status];
      announcedAnswerId = answerId;
      isStopped = false;
    }
  });

  $effect(() => {
    if (opening.isFocusWanted) {
      opening.isFocusWanted = false;
      void focusNextStep();
    }
  });

  /** Kept until the person agreed to where messages go (AI-02.2). */
  const waitingMessage = $derived(
    opening.waitingAction === null ? null : (wholeMessageOf(opening.waitingAction)?.text ?? null),
  );
  $effect(() => {
    const action = opening.waitingAction;
    if (action !== null && (chat.consent === "given" || chat.closedReason !== null)) {
      opening.waitingAction = null;
      untrack(() => void startQuickAction(action));
    }
  });

  async function startQuickAction(action: ChosenQuickAction) {
    if (chat.closedReason !== null) {
      return;
    }
    const message = wholeMessageOf(action);
    if (message !== null && canAsk) {
      followEnd();
      chat.sendQuickMessage(message);
    } else if (message !== null) {
      // Where it cannot be sent now, as during an answer, it is there to send later.
      chat.prepareQuickMessage(message);
    } else if (action.id === "generate" || action.id === "add") {
      chat.draft = draftWithQuickAction(chat.draft, action.id);
    }
    await tick();
    field?.focusEnd();
  }

  /** The field, or what stands in its place. */
  async function focusNextStep() {
    await tick();
    (field ?? consent ?? messageArea)?.focus();
  }

  async function giveConsent() {
    chat.giveConsent();
    await tick();
    field?.focus();
  }

  function send() {
    followEnd();
    const isNewChat = isNewChatCommand(chat.draft);
    chat.send();
    if (isNewChat) {
      tellNewChat();
    }
  }

  function startNewChat() {
    // Its button goes away.
    field?.focus();
    followEnd();
    chat.startNewChat();
    tellNewChat();
  }

  function tellNewChat() {
    // An answer that ran is gone with the chat, and did not fail.
    announcedAnswerId = null;
    announcement = assistantMessages.newChatStarted;
  }

  $effect(() => {
    if (chat.messages.some(needsAnswerCards)) {
      untrack(() => void answerCards.load());
    }
  });

  // Only while the panel is shown: with many findings each check costs the core some time (AI-04.5).
  $effect(() => {
    const shownChat = chat;
    return untrack(() => shownChat.followFindings());
  });

  const findingActions: FindingActions = $derived({
    asked: opening.askedFinding,
    onOpened: () => {
      opening.askedFinding = null;
      // The card is what the person reads now, however long it gets.
      isFollowingEnd = false;
    },
    checkOf: (place) => chat.findingCheckOf(place),
    onListChanges: (place) => chat.listFindingChanges(place),
    onApply: (place) => chat.applyFinding(place),
    onReviewTogether: (answerId, positions) => chat.reviewFindings(answerId, positions),
    onDismiss: (place) => chat.dismissFinding(place),
    onShowDismissed: (answerId) => chat.showDismissedFindings(answerId),
  });

  function continueAnswer() {
    // Its button goes away.
    field?.focus();
    followEnd();
    chat.continueAnswer();
  }

  function askAgain() {
    // Its button goes away too.
    field?.focus();
    followEnd();
    chat.askAgain();
  }

  function stop() {
    isStopped = true;
    chat.stop();
  }

  function stopWithEscape(event: KeyboardEvent) {
    if (event.key === "Escape" && !event.isComposing && isAnswering) {
      event.preventDefault();
      event.stopPropagation();
      field?.focus();
      stop();
    }
  }
</script>

{#snippet noLongerSeen()}
  <li class="border-t pt-2 text-center text-xs text-muted-foreground" data-no-longer-seen>
    {assistantMessages.noLongerSeen}
  </li>
{/snippet}

<!-- The key ends an answer from anywhere in the panel (AI-07.5). -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="flex h-full min-h-0 flex-col" onkeydown={stopWithEscape} data-assistant-panel>
  {#if chat.provider.keyOwner !== undefined && chat.closedReason === null}
    <!-- Above the messages and the consent alike: who pays, and where questions go (AI-13.4). -->
    <p
      class="shrink-0 border-b px-3 py-2 text-xs wrap-anywhere text-muted-foreground"
      data-assistant-key-owner
    >
      <span class="font-medium text-foreground"
        >{assistantMessages.keyOwners[chat.provider.keyOwner]}</span
      >
      {assistantMessages.provider(chat.provider.host, chat.provider.model)}
      {#if keySettingsAddress !== undefined}
        <!-- eslint-disable svelte/no-navigation-without-resolve -- resolved by whoever gives it -->
        ·
        <a
          href={keySettingsAddress}
          class="rounded-sm underline underline-offset-2 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
          >{assistantMessages.changeKey}</a
        >
        <!-- eslint-enable svelte/no-navigation-without-resolve -->
      {/if}
    </p>
  {/if}
  <!-- It scrolls, so the keyboard has to reach it. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    bind:this={messageArea}
    role="group"
    aria-label={assistantMessages.chat}
    aria-busy={isDrawingEarlier}
    tabindex="0"
    class="min-h-0 flex-1 overflow-y-auto p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    onscroll={noticeScrolling}
  >
    <div bind:this={messageContents}>
      {#if chat.messages.length === 0}
        <div class="flex flex-col gap-3" data-chat-empty>
          <div class="flex flex-col gap-1">
            <h2 class="text-sm font-medium">{assistantMessages.emptyHeading}</h2>
            <p class="text-xs text-muted-foreground">{assistantMessages.emptyText}</p>
          </div>
          <QuickActions {opening} isClosed={chat.closedReason !== null} />
        </div>
      {:else}
        <ol class="flex flex-col gap-4">
          {#each chat.messages.slice(hiddenCount) as message, drawnIndex (message.id)}
            {@const index = hiddenCount + drawnIndex}
            {#if index > 0 && index === chat.unseenMessageCount}
              {@render noLongerSeen()}
            {/if}
            <AssistantMessage
              {message}
              {tableNames}
              {groups}
              {onLocateTable}
              onArrange={(objects) => chat.arrangeTables(objects)}
              onViewChanges={() => chat.viewChanges(message.id)}
              onUndoAll={() => chat.undoChanges(message.id)}
              {findingActions}
              onContinue={canAsk && index === chat.messages.length - 1 ? continueAnswer : undefined}
              onAskAgain={canAsk && index === chat.messages.length - 1 ? askAgain : undefined}
              isSkippedOutOfView={index < chat.messages.length - newestMessageCount}
              {growAbove}
              onDrawn={() => drawnMessageIds.add(message.id)}
            />
          {/each}
          {#if chat.unseenMessageCount === chat.messages.length}
            {@render noLongerSeen()}
          {/if}
        </ol>
      {/if}
    </div>
  </div>
  <!-- On the page from the start, since only a change of it is read out. -->
  <p class="sr-only" role="status" data-assistant-announcement>{announcement}</p>
  <div class="flex max-h-2/3 shrink-0 flex-col gap-2 overflow-y-auto border-t p-3">
    <!-- There from the start too, and out of the layout while it is empty. -->
    <div role="status" class={chat.isNotKept ? "" : "sr-only"} data-chat-not-kept>
      {#if chat.isNotKept}
        <p class="text-xs text-muted-foreground">{assistantMessages.notKept}</p>
      {/if}
    </div>
    {#if chat.closedReason !== null}
      <p class="text-xs text-muted-foreground" data-assistant-closed>{chat.closedReason}</p>
    {:else if chat.consent !== "given"}
      <AssistantConsent
        bind:this={consent}
        provider={chat.provider}
        hasProviderChanged={chat.consent === "provider_changed"}
        {waitingMessage}
        onAgree={() => void giveConsent()}
      />
    {:else}
      <AssistantField
        bind:this={field}
        bind:text={chat.draft}
        {isAnswering}
        {limitReason}
        problem={chat.problem}
        onSend={send}
        onStop={stop}
      />
      <div class="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <p class="min-w-0 wrap-anywhere" data-assistant-provider>
          {#if chat.provider.keyOwner === undefined}
            {assistantMessages.provider(chat.provider.host, chat.provider.model)}
          {/if}
          {#if chat.messagesLeft !== null && chat.messagesLeft > 0}
            {chat.provider.keyOwner === undefined ? "·" : ""}
            {assistantMessages.messagesLeft(chat.messagesLeft)}
          {/if}
        </p>
        {#if chat.messages.length > 0}
          <Button
            variant="ghost"
            size="xs"
            title={assistantMessages.newChatHint}
            onclick={startNewChat}
          >
            {assistantMessages.newChat}
          </Button>
        {/if}
      </div>
    {/if}
  </div>
</div>
