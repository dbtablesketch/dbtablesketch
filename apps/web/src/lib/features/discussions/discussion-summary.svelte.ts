// The numbers of the open diagram's discussions (DS-03.1, DS-03.7): those of the badges and of the
// Discussions tab. All of them come in one request, which is made when the diagram opens, when the live
// connection tells of something new (RT-03), without one after an own write or read mark, and when the
// page becomes visible again. It is there before the panel is loaded, and knows nothing of it.
import { SvelteMap } from "svelte/reactivity";

import type {
  AnchorNumbers,
  PinnedThread,
  DiscussionSummary as SummaryAnswer,
} from "#lib/server-api/discussions-client.ts";

/** A pin that was moved here, which shows before the numbers have it. */
type MovedPin = {
  place: Pick<PinnedThread, "anchor" | "pin">;
  /** How many readings had begun when the server had stored it, null while it has not. */
  storedAtReading: number | null;
};

/** What became of a move that shows already. */
export type ShownMove = {
  /** Whether the pin was not moved again since. */
  isNewest: () => boolean;
  stored: () => void;
  /** The pin is where it was before. */
  takeBack: () => void;
};

export type DiscussionSummaryPorts = {
  readSummary: () => Promise<SummaryAnswer>;
  /** Whether the person has the diagram within reach; an answer that comes after that is dropped. */
  canRead: () => boolean;
};

export class DiscussionSummary {
  #answer = $state.raw<SummaryAnswer | null>(null);
  readonly #ports: DiscussionSummaryPorts;
  /** By the id of the thread. */
  readonly #movedPins = new SvelteMap<string, MovedPin>();
  #isReading = false;
  /** How many readings were begun. */
  #readingCount = 0;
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
  readonly canvasThreads: readonly PinnedThread[] = $derived.by(() => {
    const threads = this.#answer?.canvasThreads ?? [];
    const moved = this.#movedPins;
    return moved.size === 0
      ? threads
      : threads.map((thread) => {
          const place = moved.get(thread.id)?.place;
          return place === undefined
            ? thread
            : { ...thread, ...place, lastAnchorName: null, lastSpot: null };
        });
  });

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

  /**
   * Shows a pin at the place that it is being moved to (DS-13.3). An answer that was asked for before the
   * server had stored that still has the old place, and does not put the pin back.
   */
  showMoved(threadId: string, place: MovedPin["place"]): ShownMove {
    const move: MovedPin = { place, storedAtReading: null };
    const readingCountBefore = this.#readingCount;
    this.#movedPins.set(threadId, move);
    const isNewest = () => this.#movedPins.get(threadId) === move;
    return {
      isNewest,
      stored: () => {
        move.storedAtReading = this.#readingCount;
        // What was asked for meanwhile may be from before it, or lack what somebody did right after it.
        if (this.#isReading || this.#readingCount !== readingCountBefore) {
          void this.read();
        }
      },
      takeBack: () => {
        if (isNewest()) {
          this.#forgetMoves((other) => other === move);
        }
      },
    };
  }

  #forgetMoves(isForgotten: (move: MovedPin) => boolean): void {
    for (const [threadId, move] of this.#movedPins) {
      if (isForgotten(move)) {
        this.#movedPins.delete(threadId);
      }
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
      this.#readingCount += 1;
      try {
        this.#take(await this.#ports.readSummary(), this.#readingCount);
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
    this.#movedPins.clear();
  }

  /** An answer from before the one that shows is dropped. */
  #take(answer: SummaryAnswer, readingNumber: number): void {
    const knownCount = this.#answer?.discussionCount ?? 0;
    if (this.#ports.canRead() && answer.discussionCount >= knownCount) {
      this.#answer = answer;
      this.#forgetMoves(
        ({ storedAtReading }) => storedAtReading !== null && storedAtReading < readingNumber,
      );
    }
  }
}
