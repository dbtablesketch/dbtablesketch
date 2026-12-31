// One open thread: its messages, and everything a person does in it (DS-01 to DS-04, DS-06). It asks
// the server through the requests it is given, and knows no component.
import type { LiveDiscussionMessage } from "@dbtablesketch/core-protocol";

import { isRefusal } from "#lib/features/teams/request-problem.ts";
import {
  messageOf,
  type DiscussionAnchor,
  type DiscussionMessage,
  type DiscussionRequests,
  type DiscussionStatus,
  type DiscussionThread,
  type PinPlace,
  type StartedThread,
  type ThreadPage,
} from "#lib/server-api/discussions-client.ts";

import { isThreadId } from "./discussion-address.ts";
import { discussionProblemOf, type DiscussionProblem } from "./discussion-problem.ts";
import type { MessageDraft, MessageDrafts, SentText } from "./message-drafts.svelte.ts";
import { joinedMessages, threadAfterEvent, withAnswer, withMessage } from "./thread-after-event.ts";
import { UndoOffer, type RunLater } from "./undo-offer.svelte.ts";

export type ThreadView =
  | { kind: "loading" }
  | { kind: "failed"; problem: DiscussionProblem }
  /**
   * There is no such thread, or none any more: then with who deleted it, null when that is not known,
   * and whether its answer had text, whose field stays (RT-03.4).
   */
  | { kind: "gone"; deletedBy?: string | null; isAnswerKept?: boolean }
  | ReadyThread;

type ReadyThread = {
  kind: "ready";
  thread: DiscussionThread;
  /** In their order. */
  messages: DiscussionMessage[];
  /** What the messages before these are read with, null when there are none. */
  olderCursor: string | null;
};

/** What a thread tells the state that it is open in. */
export type ThreadEvents = {
  /** Something was stored that the list shows, also after the thread was left. */
  onChanged(thread: ThreadState): void;
  /** The person deleted it, or its last message, and has nothing unsent in it. */
  onDeleted(thread: ThreadState): void;
  /** The person has read it up to its newest message known here. */
  onRead(thread: ThreadState): void;
  /** The person has seen a message with this number that mentions them since a change. */
  onSeenAgain(thread: ThreadState, number: number): void;
};

export type ThreadTools = {
  requests: DiscussionRequests;
  drafts: MessageDrafts;
  events: ThreadEvents;
  runLater: RunLater;
  /** Resolves once the server has the person's changes of the diagram, or cannot have them now. */
  whenDiagramStored?: () => Promise<void>;
  unexpectedAnswer: string;
};

/** A message that mentions somebody since it was changed. */
type NewlyMentioning = { id: string; number: number };

export class ThreadState {
  view = $state.raw<ThreadView>({ kind: "loading" });
  /** Why the thread could not be read again; what was there still shows. */
  readProblem = $state.raw<DiscussionProblem | null>(null);
  isReadingOlder = $state(false);
  olderProblem = $state.raw<DiscussionProblem | null>(null);
  isChangingStatus = $state(false);
  statusProblem = $state.raw<DiscussionProblem | null>(null);
  /** Whether it is on its way to another object, or to the whole diagram. */
  isAttaching = $state(false);
  isDeleting = $state(false);
  deleteProblem = $state.raw<DiscussionProblem | null>(null);

  readonly id: string;
  /** The answer being written, which stays when the thread is left. */
  readonly answer: MessageDraft;
  /** Open for 10 seconds after the person resolved the thread here. */
  readonly undoOffer: UndoOffer;

  /** The answer on its way, to stand after the messages as "Sending". */
  readonly sendingMessage: SentText | null = $derived.by(() => {
    const { sending } = this.answer;
    const isStored = this.messages.some((message) => message.id === sending?.messageId);
    return isStored ? null : sending;
  });

  /**
   * The messages that mention somebody since they were changed. The person may have
   * read them before that, so for one that mentions them the server is to be told once more.
   */
  #newlyMentioning = $state.raw<readonly NewlyMentioning[]>([]);
  #idsBeingSeenAgain: readonly string[] = [];

  readonly #tools: ThreadTools;
  /** Counts the reads and what was stored in between, since only an answer to the last one counts. */
  #readCount = 0;
  #isReading = false;
  /** Counts what the live connection told, since an answer on its way may be from before it. */
  #eventCount = 0;
  /** Whether something may have been missed in the older messages, until they were read again. */
  #isOlderToRead = false;
  #isLeft = false;
  #lastReadNumber = 0;
  #numberBeingMarked = 0;

  /** With what the server answered, a thread that was just started needs no reading. */
  constructor(threadId: string, tools: ThreadTools, started: StartedThread | null = null) {
    this.id = threadId;
    this.#tools = tools;
    this.answer = tools.drafts.answerIn(threadId);
    this.undoOffer = new UndoOffer(tools.runLater);
    if (started !== null) {
      this.view = { kind: "ready", ...started, olderCursor: null };
    }
  }

  get thread(): DiscussionThread | null {
    return this.view.kind === "ready" ? this.view.thread : null;
  }

  get messages(): DiscussionMessage[] {
    return this.view.kind === "ready" ? this.view.messages : [];
  }

  /**
   * New texts of messages that do not show: deleted by somebody else, or on an older page. Nobody can
   * see these beside their message, so the panel offers them to be copied.
   */
  get changesOutOfView(): { messageId: string; draft: MessageDraft }[] {
    const isShown = (messageId: string) =>
      this.messages.some((message) => message.id === messageId && message.text !== null);
    return this.#tools.drafts
      .changesIn(this.id)
      .filter(({ messageId, draft }) => draft.isUnsent && !isShown(messageId));
  }

  /**
   * Reads the thread, the first time and again. Older messages that are here stay, and with
   * `withOlder` they are read again too, since something may have been missed in them.
   */
  async load(withOlder = false): Promise<void> {
    // A deleted thread never comes back.
    if (this.#isLeft || (this.view.kind === "gone" && this.view.deletedBy !== undefined)) {
      return;
    }
    this.#isOlderToRead ||= withOlder;
    // From a link that somebody changed. No request is made from it.
    if (!isThreadId(this.id)) {
      this.view = { kind: "gone" };
      return;
    }
    this.#readCount += 1;
    const readNumber = this.#readCount;
    const eventCount = this.#eventCount;
    const isOlderRead = this.#isOlderToRead;
    this.#isReading = true;
    if (this.view.kind !== "ready") {
      this.view = { kind: "loading" };
    }
    try {
      const page = await this.#readNewestPage(
        this.#isOlderToRead ? (this.messages[0]?.number ?? null) : null,
      );
      // With news since, the page may lack what shows already: it is read once more instead.
      if (
        readNumber === this.#readCount &&
        (eventCount === this.#eventCount || this.view.kind !== "ready")
      ) {
        this.#showNewestPage(page);
        this.#isOlderToRead &&= !isOlderRead;
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        this.#showReadFailure(error);
      }
    }
    if (readNumber === this.#readCount) {
      this.#isReading = false;
      if (eventCount !== this.#eventCount) {
        await this.load();
      }
    }
  }

  /** The newest page, with those before it as far as the message with `firstNumber`, null for none. */
  async #readNewestPage(firstNumber: number | null): Promise<ThreadPage> {
    const { requests } = this.#tools;
    let page = await requests.readThread(this.id, null);
    while (
      firstNumber !== null &&
      page.nextCursor !== null &&
      firstNumber < (page.messages[0]?.number ?? 0)
    ) {
      const older = await requests.readThread(this.id, page.nextCursor);
      const messages = joinedMessages(older.messages, page.messages);
      page = { ...page, messages, nextCursor: older.nextCursor };
    }
    return page;
  }

  /** Takes in what the live connection told of this thread (RT-03.1). */
  takeEvent(event: LiveDiscussionMessage): void {
    this.#eventCount += 1;
    if (event.kind === "thread_deleted") {
      this.#becomeGone(event.user_name);
      return;
    }
    if (this.view.kind === "ready") {
      if (event.kind === "message_changed") {
        this.#noteNewMentions([messageOf(event.message)], true);
      }
      this.view = threadAfterEvent(this.view, event);
      if (this.view.thread.status === "open") {
        this.undoOffer.end();
      }
    } else if (!this.#isReading) {
      void this.load();
    }
  }

  /**
   * The person has read it up to this number, here or in another tab, so nothing has to be told for
   * that. Answers whether it is the newest one here.
   */
  takeReadMark(lastReadNumber: number): boolean {
    this.#lastReadNumber = Math.max(this.#lastReadNumber, lastReadNumber);
    this.#forgetNewMentions(this.#newlyMentioning, lastReadNumber);
    const newestNumber = this.messages.at(-1)?.number;
    return newestNumber !== undefined && lastReadNumber >= newestNumber;
  }

  /** Puts the page of messages before the first one here in front. */
  async showOlder(): Promise<void> {
    const cursor = this.view.kind === "ready" ? this.view.olderCursor : null;
    if (cursor === null || this.isReadingOlder) {
      return;
    }
    this.isReadingOlder = true;
    this.olderProblem = null;
    try {
      let eventCount: number;
      let page: ThreadPage;
      do {
        eventCount = this.#eventCount;
        page = await this.#tools.requests.readThread(this.id, cursor);
        // What was told meanwhile may have been about a message of it.
      } while (eventCount !== this.#eventCount);
      // After a reading that began anew the page belongs to another place.
      if (this.view.kind === "ready" && this.view.olderCursor === cursor) {
        const messages = joinedMessages(page.messages, this.view.messages);
        this.view = { ...this.view, messages, olderCursor: page.nextCursor };
      }
    } catch (error) {
      this.olderProblem = this.#problemOf(error);
    } finally {
      this.isReadingOlder = false;
    }
  }

  /** Sends the answer, or tries again; false when it was not stored, with the reason in the draft. */
  async send(): Promise<boolean> {
    const message = await this.answer.send(({ messageId, text }) =>
      this.#tools.requests.addMessage(this.id, { messageId, text }),
    );
    if (message === null) {
      return false;
    }
    this.undoOffer.end();
    this.#store((view) => withAnswer(view, message));
    return true;
  }

  /** Begins to change one of the person's messages. */
  startChange(message: DiscussionMessage): void {
    if (message.text !== null) {
      this.#tools.drafts.startChange(this.id, message.id, message.text, message.mentions);
    }
  }

  /** The new text of a message that is being changed, null for any other. */
  changeOf(messageId: string): MessageDraft | null {
    return this.#tools.drafts.changeOf(this.id, messageId);
  }

  /** Gives a new text up. */
  cancelChange(messageId: string): void {
    this.#tools.drafts.endChange(this.id, messageId);
  }

  /** Stores the new text; false when it was not, with the reason in the draft. */
  async saveChange(messageId: string): Promise<boolean> {
    const draft = this.changeOf(messageId);
    if (draft === null) {
      return false;
    }
    if (draft.isUnchanged) {
      this.cancelChange(messageId);
      return true;
    }
    const message = await draft.send(({ text }) =>
      this.#tools.requests.changeMessage(this.id, messageId, text),
    );
    if (message === null) {
      return false;
    }
    this.cancelChange(messageId);
    this.#store((view) => withMessage(view, message));
    return true;
  }

  /** Deletes a message, and the thread with its last one (DS-06.5). */
  async deleteMessage(message: DiscussionMessage): Promise<boolean> {
    const isDeleted = await this.#delete(() =>
      this.#tools.requests.deleteMessage(this.id, message.id),
    );
    if (!isDeleted) {
      return false;
    }
    this.cancelChange(message.id);
    await this.#store((view) => ({ ...view, messages: messagesWithout(view.messages, message) }));
    // Only the server knows whether that was the last text: it may be on a page that is not here.
    if (this.view.kind === "gone") {
      this.#leaveDeletedThread();
    }
    return true;
  }

  async deleteThread(): Promise<boolean> {
    if (!(await this.#delete(() => this.#tools.requests.deleteThread(this.id)))) {
      return false;
    }
    this.#becomeGone(null);
    this.#tools.events.onChanged(this);
    this.#leaveDeletedThread();
    return true;
  }

  /** Resolves the thread, which stays open in the panel and offers Undo. */
  async resolve(): Promise<void> {
    // The status that holds is the one the server answered.
    if ((await this.#setStatus("resolved")) && this.thread?.status === "resolved") {
      this.undoOffer.open();
    }
  }

  /** Opens the thread again, by Reopen or by Undo. */
  async reopen(): Promise<void> {
    if (await this.#setStatus("open")) {
      this.undoOffer.end();
    }
  }

  /**
   * Attaches the thread to another object, or to the whole diagram (DS-05.3), a canvas thread with the
   * place of its pin (DS-13.3). Answers why it was not, null once it is.
   */
  async attach(anchor: DiscussionAnchor, pin?: PinPlace): Promise<DiscussionProblem | null> {
    this.isAttaching = true;
    try {
      if (anchor.kind !== "diagram") {
        // A table that was just drawn is not there before.
        await this.#tools.whenDiagramStored?.();
      }
      const thread = await this.#tools.requests.attachThread(
        this.id,
        anchor,
        ...(pin === undefined ? [] : [pin]),
      );
      this.#store((view) => ({ ...view, thread }));
      return null;
    } catch (error) {
      this.#readAfterRefusal(error);
      return this.#problemOf(error);
    } finally {
      this.isAttaching = false;
    }
  }

  /**
   * Tells the server that the person has seen this message and all before it. Nothing goes out for one
   * already told; after a failure the next time that a message is seen tells it again.
   */
  async markRead(message: DiscussionMessage): Promise<void> {
    if (message.number <= Math.max(this.#lastReadNumber, this.#numberBeingMarked)) {
      return;
    }
    this.#numberBeingMarked = message.number;
    const newlyMentioning = this.#newlyMentioning;
    try {
      await this.#tools.requests.markThreadRead(this.id, message.id);
      this.#lastReadNumber = Math.max(this.#lastReadNumber, message.number);
      this.#forgetNewMentions(newlyMentioning, message.number);
      if (message.number >= (this.messages.at(-1)?.number ?? 0)) {
        this.#tools.events.onRead(this);
      }
    } catch {
      // The person asked for nothing, so there is nothing to tell them.
    } finally {
      if (this.#numberBeingMarked === message.number) {
        this.#numberBeingMarked = 0;
      }
    }
  }

  /** Whether a change made the message mention this person, who has not seen it since. */
  isToSeeAgain(message: DiscussionMessage, userId: string): boolean {
    return this.#isNewlyMentioning(message) && message.mentions.some(({ id }) => id === userId);
  }

  /**
   * Tells the server that the person has seen a message that mentions them since a change, also when
   * they had read it before. After a failure the next time that it is seen tells it again.
   */
  async markSeenAgain(message: DiscussionMessage): Promise<void> {
    const newlyMentioning = this.#newlyMentioning;
    if (!this.#isNewlyMentioning(message) || this.#idsBeingSeenAgain.includes(message.id)) {
      return;
    }
    this.#idsBeingSeenAgain = [...this.#idsBeingSeenAgain, message.id];
    try {
      await this.#tools.requests.markThreadRead(this.id, message.id);
      this.#forgetNewMentions(newlyMentioning, message.number);
      this.#tools.events.onSeenAgain(this, message.number);
    } catch {
      // The person asked for nothing, so there is nothing to tell them.
    } finally {
      this.#idsBeingSeenAgain = this.#idsBeingSeenAgain.filter((id) => id !== message.id);
    }
  }

  /** Neither the panel nor the bubble shows it from now on. What was typed and what is on its way go on. */
  leave(): void {
    this.#isLeft = true;
    this.#readCount += 1;
    this.undoOffer.end();
    if (this.view.kind === "gone") {
      this.#tools.drafts.forgetThread(this.id);
    }
  }

  async #setStatus(status: DiscussionStatus): Promise<boolean> {
    if (this.isChangingStatus) {
      return false;
    }
    this.isChangingStatus = true;
    this.statusProblem = null;
    try {
      const thread = await this.#tools.requests.setThreadStatus(this.id, status);
      this.#store((view) => ({ ...view, thread }));
      return !this.#isLeft;
    } catch (error) {
      this.statusProblem = this.#problemOf(error);
      this.#readAfterRefusal(error);
      return false;
    } finally {
      this.isChangingStatus = false;
    }
  }

  async #delete(request: () => Promise<void>): Promise<boolean> {
    if (this.isDeleting) {
      return false;
    }
    this.isDeleting = true;
    this.deleteProblem = null;
    try {
      await request();
      return true;
    } catch (error) {
      this.deleteProblem = this.#problemOf(error);
      this.#readAfterRefusal(error);
      return false;
    } finally {
      this.isDeleting = false;
    }
  }

  /** It was deleted, whatever an answer on its way says. */
  #becomeGone(deletedBy: string | null): void {
    this.#readCount += 1;
    this.#isReading = false;
    this.view = { kind: "gone", deletedBy, isAnswerKept: this.answer.isUnsent };
    this.undoOffer.end();
  }

  /** Back to the list, unless there is unsent text: then the panel offers it to be copied first. */
  #leaveDeletedThread(): void {
    if (!this.#isLeft && !this.#tools.drafts.hasUnsentTextIn(this.id)) {
      this.#tools.events.onDeleted(this);
    }
  }

  #isNewlyMentioning(message: DiscussionMessage): boolean {
    return this.#newlyMentioning.some(({ id }) => id === message.id);
  }

  /**
   * Notes which of the messages mention somebody whom they did not mention as they are known here. One
   * that is not known here counts only when it is certain that it was changed.
   */
  #noteNewMentions(messages: DiscussionMessage[], areChanged: boolean): void {
    const added = messages.filter(({ id, mentions }) => {
      const known = this.messages.find((message) => message.id === id);
      return (
        (known !== undefined || areChanged) &&
        mentions.some((person) => !known?.mentions.some((other) => other.id === person.id))
      );
    });
    if (added.length > 0) {
      const entries = added.map(({ id, number }) => ({ id, number }));
      this.#newlyMentioning = [...this.#newlyMentioning, ...entries];
    }
  }

  /** The server has a mark up to this number, which is from when these were known. */
  #forgetNewMentions(knownThen: readonly NewlyMentioning[], lastReadNumber: number): void {
    const isSeen = (entry: NewlyMentioning) =>
      entry.number <= lastReadNumber && knownThen.includes(entry);
    if (this.#newlyMentioning.some(isSeen)) {
      this.#newlyMentioning = this.#newlyMentioning.filter((entry) => !isSeen(entry));
    }
  }

  /**
   * Shows at once what the server stored, then reads the thread again for what others did (D4). An
   * answer that is still on its way is from before and counts no more.
   */
  #store(change: (view: ReadyThread) => ReadyThread): Promise<void> {
    if (this.view.kind === "ready") {
      this.view = change(this.view);
    }
    this.#tools.events.onChanged(this);
    return this.load();
  }

  /**
   * Somebody else deleted the message or the thread, or answered in one that was the person's own:
   * reading shows which.
   */
  #readAfterRefusal(error: unknown): void {
    if (isRefusal(error, "not_found") || isRefusal(error, "forbidden")) {
      void this.load();
    }
  }

  #showNewestPage(page: ThreadPage): void {
    const { thread, messages, nextCursor } = page;
    this.readProblem = null;
    this.#noteNewMentions(messages, false);
    if (thread.status === "open") {
      this.undoOffer.end();
    }
    const known = this.view.kind === "ready" ? this.view : null;
    const firstNumber = messages[0]?.number ?? 0;
    const olderMessages = known?.messages.filter(({ number }) => number < firstNumber) ?? [];
    // When its first message is not here, others may be missing between what is here and the page.
    const isJoined = known?.messages.some(({ id }) => id === messages[0]?.id) ?? false;
    this.view =
      known !== null && nextCursor !== null && isJoined && olderMessages.length > 0
        ? {
            kind: "ready",
            thread,
            messages: [...olderMessages, ...messages],
            olderCursor: known.olderCursor,
          }
        : { kind: "ready", thread, messages, olderCursor: nextCursor };
  }

  #showReadFailure(error: unknown): void {
    if (isRefusal(error, "not_found")) {
      if (this.view.kind === "ready") {
        this.#becomeGone(null);
      } else {
        this.view = { kind: "gone" };
      }
    } else if (this.view.kind === "ready") {
      this.readProblem = this.#problemOf(error);
    } else {
      this.view = { kind: "failed", problem: this.#problemOf(error) };
    }
  }

  #problemOf(error: unknown): DiscussionProblem {
    return discussionProblemOf(error, this.#tools.unexpectedAnswer);
  }
}

/** The messages after one was deleted: the first keeps its place without a text. */
function messagesWithout(
  messages: DiscussionMessage[],
  deleted: DiscussionMessage,
): DiscussionMessage[] {
  return deleted.number === 1
    ? messages.map((message) =>
        message.id === deleted.id
          ? { ...message, text: null, mentions: [], editedAt: null }
          : message,
      )
    : messages.filter((message) => message.id !== deleted.id);
}
