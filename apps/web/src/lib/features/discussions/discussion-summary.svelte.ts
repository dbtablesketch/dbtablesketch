// The numbers of the open diagram's discussions (DS-03.1, DS-03.7): those of the badges and of the
// Discussions tab. All of them come in one request, which is made when the diagram opens, after an own
// write or read mark and when the page becomes visible again (D6 of the discussion-badges plan). It is
// there before the panel is loaded, and knows nothing of it.
import type {
  AnchorNumbers,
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
  /** Whether something happened since the request on its way was sent. */
  #isAskedAgain = false;

  constructor(ports: DiscussionSummaryPorts) {
    this.#ports = ports;
  }

  /** The numbers of every object with an open discussion, and those of the whole diagram. */
  get anchors(): readonly AnchorNumbers[] {
    return this.#answer?.anchors ?? [];
  }

  /** All unread discussions, resolved ones too. */
  get unreadCount(): number {
    return this.#answer?.unreadCount ?? 0;
  }

  /**
   * Reads the numbers, one request at a time: asked for meanwhile, they are read once more after it.
   * Without an answer the numbers stay as they were until the next occasion.
   */
  async read(): Promise<void> {
    this.#isAskedAgain = true;
    if (this.#isReading) {
      return;
    }
    this.#isReading = true;
    while (this.#isAskedAgain && this.#ports.canRead()) {
      this.#isAskedAgain = false;
      try {
        this.#take(await this.#ports.readSummary());
      } catch {
        // The panel says what is wrong with the server; a badge has no place for it.
      }
    }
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
