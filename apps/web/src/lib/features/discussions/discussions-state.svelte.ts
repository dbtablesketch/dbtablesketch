// The state of the Discussions panel (DS-02.3, DS-02.6): the list of open or resolved threads, one
// thread or the field for a new one. It asks the server through the requests it is given, and knows
// no component and nothing of the diagram but the ids of its objects.
import type {
  DiscussionAnchor,
  DiscussionRequests,
  DiscussionStatus,
  ListedThread,
  StartedThread,
} from "#lib/server-api/discussions-client.ts";

import { discussionProblemOf, type DiscussionProblem } from "./discussion-problem.ts";
import { MessageDrafts, type NewThreadDraft } from "./message-drafts.svelte.ts";
import { readFirstThreads, readNextThreads, type ReadThreads } from "./thread-list-pages.ts";
import { ThreadState, type ThreadTools } from "./thread-state.svelte.ts";
import { runLaterByTimer, type RunLater } from "./undo-offer.svelte.ts";

export type ThreadListView =
  | { kind: "loading" }
  | { kind: "failed"; problem: DiscussionProblem }
  | ({ kind: "ready" } & ReadThreads);

/** What the panel shows. The list stays as it was behind the other two. */
export type ShownDiscussions =
  { kind: "list" } | { kind: "thread"; thread: ThreadState } | { kind: "new-thread" };

export type DiscussionsPorts = {
  requests: DiscussionRequests;
  /** A new UUID v7. */
  makeId(): string;
  /** What is said about an answer that is none of the API's. */
  unexpectedAnswer: string;
  /**
   * Resolves once the server has the person's changes of the diagram, or cannot have them now: a
   * thread about a table that was just drawn would find no table there.
   */
  whenDiagramStored?: () => Promise<void>;
  /** What ends the offer to undo a Resolve, a timer without it. */
  runLater?: RunLater;
};

export class DiscussionsState {
  shown = $state.raw<ShownDiscussions>({ kind: "list" });
  /** The tab of the list. */
  status = $state<DiscussionStatus>("open");
  /** The object whose threads are listed, null for all of them. */
  listedAnchor = $state.raw<DiscussionAnchor | null>(null);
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

  /** The threads of the list, or of the one object that is asked for. */
  readonly listedThreads: ListedThread[] = $derived(
    this.list.kind === "ready" ? this.list.threads.filter((thread) => this.#isListed(thread)) : [],
  );

  readonly #requests: DiscussionRequests;
  readonly #unexpectedAnswer: string;
  readonly #whenDiagramStored: (() => Promise<void>) | undefined;
  readonly #threadTools: ThreadTools;
  /** Counts the lists asked for, since only the answer to the last one counts. */
  #readCount = 0;

  constructor(ports: DiscussionsPorts) {
    const { requests, unexpectedAnswer } = ports;
    this.#requests = requests;
    this.#unexpectedAnswer = unexpectedAnswer;
    this.#whenDiagramStored = ports.whenDiagramStored;
    this.drafts = new MessageDrafts({ makeId: () => ports.makeId(), unexpectedAnswer });
    this.#threadTools = {
      requests,
      drafts: this.drafts,
      runLater: ports.runLater ?? runLaterByTimer,
      unexpectedAnswer,
      events: {
        onChanged: (thread) => this.#takeChange(thread),
        onDeleted: () => this.showList(),
        onRead: (thread) => this.#takeRead(thread.id),
      },
    };
  }

  /** The thread that is open, null for the list and for a new one. */
  get openThread(): ThreadState | null {
    return this.shown.kind === "thread" ? this.shown.thread : null;
  }

  get newThread(): NewThreadDraft {
    return this.drafts.newThread;
  }

  /**
   * Reads what shows again, as far as it was loaded: when the panel opens and when the page becomes
   * visible (D4 of the discussions-panel plan).
   */
  async load(): Promise<void> {
    await Promise.all([this.#readList(), this.openThread?.load()]);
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
  async listThreadsOf(anchor: DiscussionAnchor | null): Promise<void> {
    this.listedAnchor = anchor;
    this.showList();
    if (this.listedThreads.length === 0) {
      await this.showMore();
    }
  }

  /**
   * Adds the next page, and with one object more of them until one of its threads comes. After a
   * failure only `isAskedAgain` does.
   */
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
    const knownIds = idsOf(list.threads);
    this.isReadingMore = true;
    this.moreProblem = null;
    try {
      await this.#readOn(readNumber, list, (threads) =>
        threads.some((thread) => !knownIds.has(thread.id) && this.#isListed(thread)),
      );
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
      this.#show({ kind: "thread", thread: new ThreadState(threadId, this.#threadTools) });
    }
    await this.openThread?.load();
  }

  /**
   * Opens the field for a new thread about this object. Text that is already in it stays; while it is
   * on its way it keeps what it is about.
   */
  showNewThread(anchor: DiscussionAnchor): void {
    if (this.newThread.sending === null) {
      this.newThread.anchor = anchor;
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

  /** Starts the thread, or tries again, and opens it; false when it was not stored. */
  async startThread(): Promise<boolean> {
    const { anchor } = this.newThread;
    const started = await this.newThread.send(
      async (sentText) => {
        if (anchor.kind !== "diagram" && this.#whenDiagramStored !== undefined) {
          await this.#whenDiagramStored();
        }
        return this.#requests.startThread({ ...sentText, anchor });
      },
      anchor.kind === "diagram" ? anchor.kind : `${anchor.kind} ${anchor.id}`,
    );
    if (started === null) {
      return false;
    }
    if (this.shown.kind === "new-thread") {
      this.#showStarted(started);
    }
    void this.#readList();
    return true;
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
    const leastCount = this.list.kind === "ready" ? this.list.threads.length : 0;
    if (this.list.kind === "failed") {
      this.list = { kind: "loading" };
    }
    this.isReading = true;
    this.isReadingMore = false;
    this.moreProblem = null;
    try {
      const first = await readFirstThreads(this.#readPage);
      await this.#readOn(
        readNumber,
        first,
        (threads) =>
          threads.length >= leastCount && threads.some((thread) => this.#isListed(thread)),
      );
      if (readNumber === this.#readCount) {
        this.readProblem = null;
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

  /** Reads page after page until there are enough threads or no more, then shows them all at once. */
  async #readOn(
    readNumber: number,
    start: ReadThreads,
    isEnough: (threads: ListedThread[]) => boolean,
  ): Promise<void> {
    let read = start;
    while (readNumber === this.#readCount && read.nextCursor !== null && !isEnough(read.threads)) {
      read = await readNextThreads(this.#readPage, read);
    }
    if (readNumber === this.#readCount) {
      this.list = { kind: "ready", ...read };
    }
  }

  readonly #readPage = (cursor: string | null) => this.#requests.listThreads(this.status, cursor);

  #showReadFailure(error: unknown): void {
    const problem = this.#problemOf(error);
    if (this.list.kind === "ready") {
      this.readProblem = problem;
    } else {
      this.list = { kind: "failed", problem };
    }
  }

  #show(shown: ShownDiscussions): void {
    this.openThread?.leave();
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
    void this.#readList();
    const { openThread } = this;
    if (openThread !== null && openThread !== changed && openThread.id === changed.id) {
      void openThread.load();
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

  #isListed(thread: ListedThread): boolean {
    return this.listedAnchor === null || isSameAnchor(thread.anchor, this.listedAnchor);
  }

  #problemOf(error: unknown): DiscussionProblem {
    return discussionProblemOf(error, this.#unexpectedAnswer);
  }
}

const idsOf = (threads: ListedThread[]): ReadonlySet<string> =>
  new Set(threads.map((thread) => thread.id));

export function isSameAnchor(first: DiscussionAnchor, second: DiscussionAnchor): boolean {
  if (first.kind === "diagram" || second.kind === "diagram") {
    return first.kind === second.kind;
  }
  return first.kind === second.kind && first.id === second.id;
}
