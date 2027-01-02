// The state of the Discussions panel (DS-02.3, DS-02.6): the list of open or resolved threads, one
// thread or the field for a new one. The Threads tab has one of its own (DS-12.5), which also has the
// thread in the bubble beside its pin. It asks the server through the requests it is given, and knows no
// component and nothing of the diagram but the ids of its objects.
import type { LiveDiscussionMessage } from "@dbtablesketch/core-protocol";

import type {
  DiscussedObjectId,
  DiscussionAnchor,
  DiscussionRequests,
  DiscussionStatus,
  ListedThread,
  PinPlace,
  StartedThread,
  ThreadKind,
} from "#lib/server-api/discussions-client.ts";

import { AttachMode, type AttachWords, type TellOfAttaching } from "./attach-mode.svelte.ts";
import { discussionProblemOf, type DiscussionProblem } from "./discussion-problem.ts";
import { MessageDrafts, type NewThreadDraft } from "./message-drafts.svelte.ts";
import { MentionablePeople } from "./mentionable-people.svelte.ts";
import { readFirstThreads, readNextThreads, type ReadThreads } from "./thread-list-pages.ts";
import { ThreadState, type ThreadTools } from "./thread-state.svelte.ts";
import { threadsAfterEvent } from "./threads-after-event.ts";
import { runLaterByTimer, type RunLater } from "./undo-offer.svelte.ts";

export type ThreadListView =
  | { kind: "loading" }
  | { kind: "failed"; problem: DiscussionProblem }
  | ({ kind: "ready" } & ReadThreads);

/** What the panel shows. The list stays as it was behind the other two. */
export type ShownDiscussions =
  { kind: "list" } | { kind: "thread"; thread: ThreadState } | { kind: "new-thread" };

export type DiscussionsPorts = {
  /** Those of the threads of its kind. */
  requests: DiscussionRequests;
  /** Which threads it has, discussions without it. */
  kind?: ThreadKind;
  /** A new UUID v7. */
  makeId(): string;
  /** What is said about an answer that is none of the API's. */
  unexpectedAnswer: string;
  /**
   * Resolves once the server has the person's changes of the diagram, or cannot have them now: a
   * thread about a table that was just drawn would find no table there.
   */
  whenDiagramStored?: () => Promise<void>;
  /** Says what came of attaching a thread elsewhere, nothing without it. */
  tellOfAttaching?: TellOfAttaching;
  /** What the mode says in which something is chosen for a thread, as of a discussion without it. */
  words?: AttachWords;
  /** What ends the offer to undo a Resolve, a timer without it. */
  runLater?: RunLater;
};

export class DiscussionsState {
  shown = $state.raw<ShownDiscussions>({ kind: "list" });
  /**
   * The canvas thread in the bubble beside its pin, whatever the panel shows. When both show the same
   * thread it is one state, so what is typed, done and read in one is so in the other (DS-12.2).
   */
  threadBesidePin = $state.raw<ThreadState | null>(null);
  /** The tab of the list. */
  status = $state<DiscussionStatus>("open");
  /** The object whose threads are listed, null for all of them. */
  listedObject = $state.raw<DiscussedObjectId | null>(null);
  list = $state.raw<ThreadListView>({ kind: "loading" });
  /** Whether the list is being read from its start; what was there still shows. */
  isReading = $state(false);
  isReadingMore = $state(false);
  /** Why the list could not be read again, and why its next page did not come. */
  readProblem = $state.raw<DiscussionProblem | null>(null);
  moreProblem = $state.raw<DiscussionProblem | null>(null);
  isMarkingAllRead = $state(false);
  /** Whether what was asked for from outside waits for the focus; the panel gives it once it shows. */
  isFocusWanted = $state(false);
  markAllReadProblem = $state.raw<DiscussionProblem | null>(null);

  /** What was typed and not sent, here and in every thread. */
  readonly drafts: MessageDrafts;
  /** While something is chosen that the open thread is to be about (DS-05.3). */
  readonly attachMode: AttachMode;

  readonly listedThreads: ListedThread[] = $derived(
    this.list.kind === "ready" ? this.list.threads : [],
  );

  readonly #requests: DiscussionRequests;
  readonly #kind: ThreadKind;
  readonly #unexpectedAnswer: string;
  readonly #whenDiagramStored: (() => Promise<void>) | undefined;
  readonly #threadTools: ThreadTools;
  readonly #mentionable: MentionablePeople;
  /** Counts the lists asked for, since only the answer to the last one counts. */
  #readCount = 0;
  /** The count that the list has to have, told since it is being read. */
  #wantedCount = 0;

  constructor(ports: DiscussionsPorts) {
    const { requests, unexpectedAnswer } = ports;
    this.#requests = requests;
    this.#kind = ports.kind ?? "discussion";
    this.#unexpectedAnswer = unexpectedAnswer;
    this.#whenDiagramStored = ports.whenDiagramStored;
    this.#mentionable = new MentionablePeople(() => requests.readPeople());
    this.drafts = new MessageDrafts({
      makeId: () => ports.makeId(),
      mentionable: this.#mentionable,
      unexpectedAnswer,
    });
    this.attachMode = new AttachMode(ports.tellOfAttaching ?? (() => {}), ports.words);
    this.#threadTools = {
      requests,
      drafts: this.drafts,
      runLater: ports.runLater ?? runLaterByTimer,
      whenDiagramStored: ports.whenDiagramStored,
      unexpectedAnswer,
      events: {
        onChanged: (thread) => this.#takeChange(thread),
        onDeleted: (thread) => this.#closeDeleted(thread),
        onRead: (thread) => this.#takeRead(thread.id),
        onSeenAgain: (thread, number) => this.takeReadMark(thread.id, number),
      },
    };
  }

  /** The thread that is open, null for the list and for a new one. */
  get openThread(): ThreadState | null {
    return this.shown.kind === "thread" ? this.shown.thread : null;
  }

  /** The thread of the panel and the one of the bubble, once when they are the same. */
  get #openThreads(): ThreadState[] {
    const { openThread, threadBesidePin } = this;
    const others = openThread === threadBesidePin ? [] : [threadBesidePin];
    return [openThread, ...others].filter((thread) => thread !== null);
  }

  get newThread(): NewThreadDraft {
    return this.drafts.newThread;
  }

  /**
   * Reads what shows again, as far as it was loaded: when the panel opens and when the page becomes
   * visible (D4 of the discussions-panel plan).
   */
  async load(): Promise<void> {
    this.#mentionable.forget();
    await Promise.all([this.#readList(), this.openThread?.load()]);
  }

  /**
   * Reads again what the live connection may have missed: the list, whose read marks have no count, and
   * with `hasMissedEvents` the open threads with their older messages (RT-03.3).
   */
  readAgain(hasMissedEvents: boolean): void {
    this.#readListUpTo(Number.POSITIVE_INFINITY);
    if (hasMissedEvents) {
      for (const thread of this.#openThreads) {
        void thread.load(true).then(() => this.#endAttachingWhenGone());
      }
    }
  }

  /**
   * Takes in what somebody stored, `isOwn` for this person here or in another tab (RT-03.1).
   * `isCanvasThread` says whether the thread is known to have a pin, which not every event tells.
   */
  takeEvent(event: LiveDiscussionMessage, isOwn: boolean, isCanvasThread = false): void {
    this.#takeEventIntoList(event, isOwn, this.#isOfOtherKind(event, isCanvasThread));
    const thread = this.#openThreads.find(({ id }) => id === event.thread_id);
    if (thread !== undefined) {
      thread.takeEvent(event);
      this.#endAttachingWhenGone();
    }
  }

  /** Whether it is about a thread that this list never has (DS-12.6). */
  #isOfOtherKind(event: LiveDiscussionMessage, isCanvasThread: boolean): boolean {
    const isOfCanvasThreads = this.#kind === "canvas_thread";
    if ("thread" in event) {
      return (event.thread.pin !== null) !== isOfCanvasThreads;
    }
    const isListed = this.listedThreads.some(({ id }) => id === event.thread_id);
    return isCanvasThread !== isOfCanvasThreads && !isListed;
  }

  /** The person has read a thread up to this number, or everything with null (RT-03.5). */
  takeReadMark(threadId: string | null, lastReadNumber: number | null): void {
    const thread = this.#openThreads.find(({ id }) => id === threadId);
    if (thread !== undefined && lastReadNumber !== null && thread.takeReadMark(lastReadNumber)) {
      this.#takeRead(thread.id);
      return;
    }
    const isListed = this.listedThreads.some((thread) => thread.id === threadId && thread.isUnread);
    if (threadId === null || isListed || this.isReading) {
      this.#readListUpTo(Number.POSITIVE_INFINITY);
    }
  }

  /** Changes the tab of the list. */
  async showStatus(status: DiscussionStatus): Promise<void> {
    if (status !== this.status) {
      this.status = status;
      this.list = { kind: "loading" };
      await this.#readList();
    }
  }

  /** Lists the threads of one object, all with null, and goes back to the list. */
  async listThreadsOf(object: DiscussedObjectId | null): Promise<void> {
    this.listedObject = object;
    this.list = { kind: "loading" };
    this.showList();
    await this.#readList();
  }

  /** Adds the next page. After a failure only `isAskedAgain` does. */
  async showMore(isAskedAgain = false): Promise<void> {
    const { list } = this;
    if (
      list.kind !== "ready" ||
      list.nextCursor === null ||
      this.isReading ||
      this.isReadingMore ||
      (this.moreProblem !== null && !isAskedAgain)
    ) {
      return;
    }
    const readNumber = this.#readCount;
    this.isReadingMore = true;
    this.moreProblem = null;
    try {
      const read = await readNextThreads(this.#readPage, list);
      if (readNumber === this.#readCount) {
        this.list = { kind: "ready", ...read };
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        this.moreProblem = this.#problemOf(error);
      }
    } finally {
      if (readNumber === this.#readCount) {
        this.isReadingMore = false;
      }
    }
  }

  showList(): void {
    this.#show({ kind: "list" });
  }

  /** Opens a thread, from the list or by its link. */
  async showThread(threadId: string): Promise<void> {
    if (this.openThread?.id !== threadId) {
      this.#show({ kind: "thread", thread: this.#threadWith(threadId) });
    }
    await this.openThread?.load();
  }

  /** Opens a canvas thread in the bubble beside its pin, or reads the one there again. */
  async showBesidePin(threadId: string): Promise<void> {
    this.#mentionable.forget();
    if (this.threadBesidePin?.id !== threadId) {
      this.#putBesidePin(this.#threadWith(threadId));
    }
    await this.threadBesidePin?.load();
  }

  /** Opens a canvas thread that was just stored there. */
  showStartedBesidePin(started: StartedThread): void {
    const thread = new ThreadState(started.thread.id, this.#threadTools, started);
    this.#putBesidePin(thread);
    // Sent again it may have answers by now, and only its first message comes back.
    void thread.load();
  }

  closeBesidePin(): void {
    this.#putBesidePin(null);
  }

  /**
   * Stores where the pin of a canvas thread is and what it is connected to, whether the thread is open or
   * not (DS-13.3). Answers why it was not, null once it is.
   */
  movePin(
    threadId: string,
    anchor: DiscussionAnchor,
    pin: PinPlace,
  ): Promise<DiscussionProblem | null> {
    const openThread = this.#openThreads.find(({ id }) => id === threadId);
    if (openThread !== undefined) {
      return openThread.attach(anchor, pin);
    }
    const thread = new ThreadState(threadId, this.#threadTools);
    // Nothing shows it, so its messages are not read.
    thread.leave();
    return thread.attach(anchor, pin);
  }

  /** The state of a thread, the one that is open already when there is one. */
  #threadWith(threadId: string): ThreadState {
    return (
      this.#openThreads.find(({ id }) => id === threadId) ??
      new ThreadState(threadId, this.#threadTools)
    );
  }

  #putBesidePin(thread: ThreadState | null): void {
    const before = this.threadBesidePin;
    if (before !== thread && before !== this.openThread) {
      before?.leave();
      if (before !== null && this.attachMode.thread === before) {
        this.attachMode.cancel();
      }
    }
    this.threadBesidePin = thread;
  }

  #closeDeleted(thread: ThreadState): void {
    if (this.openThread === thread) {
      this.showList();
    }
    if (this.threadBesidePin === thread) {
      this.closeBesidePin();
    }
  }

  /**
   * Opens the field for a new thread about this object. Text that is already in it stays; while it is
   * on its way it keeps what it is about.
   */
  showNewThread(anchor: DiscussionAnchor): void {
    if (this.newThread.sending === null) {
      this.newThread.setAnchor(anchor);
    }
    this.#show({ kind: "new-thread" });
  }

  /** Opens the field for a new thread from outside of the panel, which may not be on the page yet. */
  askForNewThread(anchor: DiscussionAnchor): void {
    this.showNewThread(anchor);
    this.isFocusWanted = true;
  }

  /** Opens a thread from outside of the panel, by the id that a link has (DS-02.5). */
  askForThread(threadId: string): void {
    this.isFocusWanted = true;
    void this.showThread(threadId);
  }

  /** Lists the open threads of an object from outside of the panel, by its badge (DS-03.2). */
  askForThreadsOf(object: DiscussedObjectId): void {
    this.isFocusWanted = true;
    this.status = "open";
    void this.listThreadsOf(object);
  }

  /** Starts the thread, or tries again, and opens it; false when it was not stored. */
  async startThread(): Promise<boolean> {
    const started = await this.#sendNewThread(this.newThread);
    if (started === null) {
      return false;
    }
    if (this.shown.kind === "new-thread") {
      this.#showStarted(started);
    }
    void this.#readList();
    return true;
  }

  /** Starts the thread about the whole diagram, whose object the server does not have (DS-05.5). */
  startThreadOfDiagram(): Promise<boolean> {
    if (this.newThread.sending === null) {
      this.newThread.setAnchor({ kind: "diagram" });
    }
    return this.startThread();
  }

  /**
   * Starts the thread that is typed beside a pin at this place, or tries again; null when it was not
   * stored. What the panel shows stays.
   */
  async startCanvasThread(pin: PinPlace): Promise<StartedThread | null> {
    const started = await this.#sendNewThread(this.drafts.newCanvasThread, pin);
    if (started !== null) {
      this.#readListIfShown();
    }
    return started;
  }

  #sendNewThread(draft: NewThreadDraft, pin?: PinPlace): Promise<StartedThread | null> {
    const { anchor } = draft;
    const target = anchor.kind === "diagram" ? anchor.kind : `${anchor.kind} ${anchor.id}`;
    return draft.send(
      async (sentText) => {
        if (anchor.kind !== "diagram" && this.#whenDiagramStored !== undefined) {
          await this.#whenDiagramStored();
        }
        return this.#requests.startThread({ ...sentText, anchor, ...(pin && { pin }) });
      },
      pin === undefined ? target : `${target} at ${pin.x} ${pin.y}`,
    );
  }

  /** Marks as read what the list has shown, and nothing that came in after it was read (DS-03.6). */
  async markAllRead(): Promise<void> {
    if (this.list.kind !== "ready" || this.isMarkingAllRead) {
      return;
    }
    this.isMarkingAllRead = true;
    this.markAllReadProblem = null;
    try {
      await this.#requests.markAllRead(this.list.seenCount);
      await this.#readList();
    } catch (error) {
      this.markAllReadProblem = this.#problemOf(error);
    } finally {
      this.isMarkingAllRead = false;
    }
  }

  /** Reads the list from its start up to as many threads as there were. */
  async #readList(): Promise<void> {
    this.#readCount += 1;
    const readNumber = this.#readCount;
    this.#wantedCount = 0;
    const leastCount = this.list.kind === "ready" ? this.list.threads.length : 0;
    if (this.list.kind === "failed") {
      this.list = { kind: "loading" };
    }
    this.isReading = true;
    this.isReadingMore = false;
    this.moreProblem = null;
    try {
      // Page after page until there are enough threads or no more, then all of them show at once.
      let read = await readFirstThreads(this.#readPage);
      while (
        readNumber === this.#readCount &&
        read.nextCursor !== null &&
        read.threads.length < leastCount
      ) {
        read = await readNextThreads(this.#readPage, read);
      }
      if (readNumber === this.#readCount) {
        this.list = { kind: "ready", ...read };
        this.readProblem = null;
        if (read.seenCount < this.#wantedCount) {
          void this.#readList();
        }
      }
    } catch (error) {
      if (readNumber === this.#readCount) {
        this.#showReadFailure(error);
      }
    } finally {
      if (readNumber === this.#readCount) {
        this.isReading = false;
      }
    }
  }

  /** Reads the list, once more after a reading that has not come so far. */
  #readListUpTo(count: number): void {
    if (this.isReading) {
      this.#wantedCount = Math.max(this.#wantedCount, count);
    } else {
      this.#readListIfShown();
    }
  }

  /**
   * Nobody has looked at the list of the canvas threads before its tab is opened, which reads it: the
   * bubble alone does not need it. A discussion is only ever open in its panel.
   */
  #readListIfShown(): void {
    if (this.#kind === "discussion" || this.#readCount > 0) {
      void this.#readList();
    }
  }

  #takeEventIntoList(event: LiveDiscussionMessage, isOwn: boolean, isOfOtherKind: boolean): void {
    const { list, status } = this;
    const count = event.discussion_count;
    if (list.kind === "ready" && !this.isReading && !this.isReadingMore) {
      if (count <= list.seenCount) {
        return;
      }
      const object = this.listedObject;
      const shown = { threads: list.threads, status, object, hasMore: list.nextCursor !== null };
      const threadsNow = () =>
        isOfOtherKind ? list.threads : threadsAfterEvent(shown, event, isOwn);
      const threads = count === list.seenCount + 1 ? threadsNow() : null;
      if (threads !== null) {
        this.list = { ...list, threads, seenCount: count };
        return;
      }
    }
    this.#readListUpTo(count);
  }

  /** Nothing can be chosen any more for a discussion that somebody deleted. */
  #endAttachingWhenGone(): void {
    if (this.attachMode.thread?.view.kind === "gone") {
      this.attachMode.endGone();
    }
  }

  readonly #readPage = (cursor: string | null) =>
    this.#requests.listThreads(this.status, cursor, this.listedObject);

  #showReadFailure(error: unknown): void {
    const problem = this.#problemOf(error);
    if (this.list.kind === "ready") {
      this.readProblem = problem;
    } else {
      this.list = { kind: "failed", problem };
    }
  }

  #show(shown: ShownDiscussions): void {
    if (this.openThread !== this.threadBesidePin) {
      this.openThread?.leave();
    }
    this.attachMode.cancel();
    this.shown = shown;
  }

  #showStarted(started: StartedThread): void {
    const thread = new ThreadState(started.thread.id, this.#threadTools, started);
    this.#show({ kind: "thread", thread });
    // Sent again it may have answers by now, and only its first message comes back.
    void thread.load();
  }

  /** Something was stored in a thread, which may have been left and opened again since. */
  #takeChange(changed: ThreadState): void {
    this.#readListIfShown();
    const reopened = this.#openThreads.find(({ id }) => id === changed.id);
    if (reopened !== undefined && reopened !== changed) {
      void reopened.load();
    }
  }

  #takeRead(threadId: string): void {
    if (this.list.kind === "ready") {
      const threads = this.list.threads.map((thread) =>
        thread.id === threadId ? { ...thread, isUnread: false } : thread,
      );
      this.list = { ...this.list, threads };
    }
    // A list on its way may be from before the mark.
    if (this.isReading || this.isReadingMore) {
      void this.#readList();
    }
  }

  #problemOf(error: unknown): DiscussionProblem {
    return discussionProblemOf(error, this.#unexpectedAnswer);
  }
}
