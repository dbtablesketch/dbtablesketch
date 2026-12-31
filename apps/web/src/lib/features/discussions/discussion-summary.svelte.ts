// The numbers of the open diagram's discussions (DS-03.1, DS-03.7): those of the badges and of the
// Discussions tab. All of them come in one request, which is made when the diagram opens, when the live
// connection tells of something new (RT-03), without one after an own write or read mark, and when the
// page becomes visible again. It is there before the panel is loaded, and knows nothing of it.
import type {
  AnchorNumbers,
  PinnedThread,
  DiscussionSummary as SummaryAnswer,
} from "#lib/server-api/discussions-client.ts";

export type DiscussionSummaryPorts = {
  readSummary: () => Promise<SummaryAnswer>;
  /** Whether the person has the diagram within reach; an answer that comes after that is dropped. */
  canRead: () => boolean;
};

export class DiscussionSummary {
  #answer = $state.raw<SummaryAnswer | null>(null);
  readonly #ports: DiscussionSummaryPorts;
  #isReading = false;
  #reading = Promise.resolve();
  /** The count that the numbers have to have, asked for since the request on its way was sent. */
  #wantedCount = -1;

  constructor(ports: DiscussionSummaryPorts) {
    this.#ports = ports;
  }

  /** The numbers of every object with an open discussion, and those of the whole diagram. */
  get anchors(): readonly AnchorNumbers[] {
    return this.#answer?.anchors ?? [];
  }

  /** The count of the diagram's discussions that the numbers are from, null before the first answer. */
  get discussionCount(): number | null {
    return this.#answer?.discussionCount ?? null;
  }

  /** Every canvas thread, whose pins come with the numbers (DS-13.6). */
  get canvasThreads(): readonly PinnedThread[] {
    return this.#answer?.canvasThreads ?? [];
  }

  hasCanvasThread(threadId: string): boolean {
    return this.canvasThreads.some(({ id }) => id === threadId);
  }

  /** Shows a canvas thread that was just stored here, before the next answer has it too. */
  addCanvasThread(started: PinnedThread): void {
    const answer = this.#answer;
    if (answer !== null && !this.hasCanvasThread(started.id)) {
      this.#answer = { ...answer, canvasThreads: [...answer.canvasThreads, started] };
    }
  }

  /** All unread discussions, resolved ones too. */
  get unreadCount(): number {
    return this.#answer?.unreadCount ?? 0;
  }

  /** All unread canvas threads, resolved ones too (DS-12.5). */
  get unreadCanvasThreadCount(): number {
    return this.#answer?.unreadCanvasThreadCount ?? 0;
  }

  /** Resolves once there are numbers, or the server gave none. */
  readOnce(): Promise<void> {
    return this.read(0);
  }

  /**
   * Reads the numbers, one request at a time: asked for meanwhile, they are read once more after it.
   * With a count only when they are from before it. Without an answer the numbers stay as they were
   * until the next occasion. Resolves once nothing is being read any more.
   */
  read(upToCount = Number.POSITIVE_INFINITY): Promise<void> {
    this.#wantedCount = Math.max(this.#wantedCount, upToCount);
    if (!this.#isReading) {
      this.#reading = this.#readWanted();
    }
    return this.#reading;
  }

  async #readWanted(): Promise<void> {
    this.#isReading = true;
    while (this.#wantedCount > (this.#answer?.discussionCount ?? -1) && this.#ports.canRead()) {
      this.#wantedCount = -1;
      try {
        this.#take(await this.#ports.readSummary());
      } catch {
        // The panel says what is wrong with the server; a badge has no place for it.
      }
    }
    this.#wantedCount = -1;
    this.#isReading = false;
  }

  /** Forgets the numbers of a person who is not signed in any more. */
  forget(): void {
    this.#answer = null;
  }

  /** An answer from before the one that shows is dropped. */
  #take(answer: SummaryAnswer): void {
    const knownCount = this.#answer?.discussionCount ?? 0;
    if (this.#ports.canRead() && answer.discussionCount >= knownCount) {
      this.#answer = answer;
    }
  }
}
