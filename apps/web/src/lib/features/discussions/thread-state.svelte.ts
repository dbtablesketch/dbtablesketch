// One open thread: its messages, and everything a person does in it (DS-01 to DS-04, DS-06). It asks
// the server through the requests it is given, and knows no component.
import { isRefusal } from "#lib/features/teams/request-problem.ts";
import type {
  DiscussionAnchor,
  DiscussionMessage,
  DiscussionRequests,
  DiscussionStatus,
  DiscussionThread,
  StartedThread,
  ThreadPage,
} from "#lib/server-api/discussions-client.ts";

import { isThreadId } from "./discussion-address.ts";
import { discussionProblemOf, type DiscussionProblem } from "./discussion-problem.ts";
import type { MessageDraft, MessageDrafts, SentText } from "./message-drafts.svelte.ts";
import { UndoOffer, type RunLater } from "./undo-offer.svelte.ts";

export type ThreadView =
  | { kind: "loading" }
  | { kind: "failed"; problem: DiscussionProblem }
  /** There is no such thread, or none any more. */
  | { kind: "gone" }
  | ReadyThread;

type ReadyThread = {
  kind: "ready";
  thread: DiscussionThread;
  /** In their order. */
  messages: DiscussionMessage[];
  /** What the messages before these are read with, null when there are none. */
  olderCursor: string | null;
};

/** What a thread tells the panel. */
export type ThreadEvents = {
  /** Something was stored that the list shows, also after the thread was left. */
  onChanged(thread: ThreadState): void;
  /** The person deleted it, or its last message, and has nothing unsent in it. */
  onDeleted(thread: ThreadState): void;
  /** The person has read it up to its newest message known here. */
  onRead(thread: ThreadState): void;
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

  readonly #tools: ThreadTools;
  /** Counts the reads and what was stored in between, since only an answer to the last one counts. */
  #readCount = 0;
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

  /** Reads the thread, the first time and again; older messages that are here stay. */
  async load(): Promise<void> {
    if (this.#isLeft) {
      return;
    }
    // From a link that somebody changed. No request is made from it.
    if (!isThreadId(this.id)) {
      this.view = { kind: "gone" };
      return;
    }
    this.#readCount += 1;
    const readNumber = this.#readCount;
    if (this.view.kind !== "ready") {
      this.view = { kind: "loading" };
    }
    try {
      const page = await this.#tools.requests.readThread(this.id, null);
      if (readNumber === this.#readCount) {
        this.#showNewestPage(page);
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        this.#showReadFailure(error);
      }
    }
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
      const page = await this.#tools.requests.readThread(this.id, cursor);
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
    // An answer opens a resolved thread again (DS-04.2).
    this.undoOffer.end();
    this.#store((view) => ({
      ...view,
      thread: { ...view.thread, status: "open", resolvedBy: null, resolvedAt: null },
      messages: joinedMessages(view.messages, [message]),
    }));
    return true;
  }

  /** Begins to change one of the person's messages. */
  startChange(message: DiscussionMessage): void {
    if (message.text !== null) {
      this.#tools.drafts.startChange(this.id, message.id, message.text);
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
    if (draft.text === draft.originalText) {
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
    this.#store((view) => ({
      ...view,
      messages: view.messages.map((known) => (known.id === message.id ? message : known)),
    }));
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
    this.#readCount += 1;
    this.view = { kind: "gone" };
    this.undoOffer.end();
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
   * Attaches the thread to another object, or to the whole diagram (DS-05.3). Answers why it was not,
   * null once it is.
   */
  async attach(anchor: DiscussionAnchor): Promise<DiscussionProblem | null> {
    this.isAttaching = true;
    try {
      if (anchor.kind !== "diagram") {
        // A table that was just drawn is not there before.
        await this.#tools.whenDiagramStored?.();
      }
      const thread = await this.#tools.requests.attachThread(this.id, anchor);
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
    try {
      await this.#tools.requests.markThreadRead(this.id, message.id);
      this.#lastReadNumber = Math.max(this.#lastReadNumber, message.number);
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

  /** The panel shows something else from now on. What was typed and what is on its way go on. */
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

  /** Back to the list, unless there is unsent text: then the panel offers it to be copied first. */
  #leaveDeletedThread(): void {
    if (!this.#isLeft && !this.#tools.drafts.hasUnsentTextIn(this.id)) {
      this.#tools.events.onDeleted(this);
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
      this.undoOffer.end();
      this.view = { kind: "gone" };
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

/** Both lists as one in the order of the numbers, each message once and as the second list has it. */
function joinedMessages(
  first: DiscussionMessage[],
  second: DiscussionMessage[],
): DiscussionMessage[] {
  const messagesById = new Map([...first, ...second].map((message) => [message.id, message]));
  return [...messagesById.values()].sort((earlier, later) => earlier.number - later.number);
}

/** The messages after one was deleted: the first keeps its place without a text. */
function messagesWithout(
  messages: DiscussionMessage[],
  deleted: DiscussionMessage,
): DiscussionMessage[] {
  return deleted.number === 1
    ? messages.map((message) =>
        message.id === deleted.id ? { ...message, text: null, editedAt: null } : message,
      )
    : messages.filter((message) => message.id !== deleted.id);
}
