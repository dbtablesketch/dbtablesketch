// What the live connection says of the open diagram's discussions (RT-03): each stored write has the
// next count, so a gap means that something was missed, and then everything that shows is read again.
// It is there before the panel is loaded, and brings the numbers of the badges and the tab up to date.
// Without a connection it looks for news itself.
import type {
  Id,
  LiveDiscussionCountMessage,
  LiveDiscussionMessage,
  LiveDiscussionReadMessage,
  LiveJoinedMessage,
} from "@dbtablesketch/core-protocol";

import type { DiscussionSummary } from "./discussion-summary.svelte.ts";
import type { DiscussionsState } from "./discussions-state.svelte.ts";

/** A message about discussions, or null when the connection is gone. */
export type LiveDiscussionNews =
  | LiveJoinedMessage
  | LiveDiscussionMessage
  | LiveDiscussionCountMessage
  | LiveDiscussionReadMessage
  | null;

/** What a state is told of. */
type ToldState = Pick<DiscussionsState, "readAgain" | "takeEvent" | "takeReadMark">;

export type LiveDiscussionsPorts = {
  summary: Pick<DiscussionSummary, "discussionCount" | "hasCanvasThread" | "read">;
  /** The state of the panel, null until it is loaded. */
  panel: () => ToldState | null;
  /** That of the canvas threads, loaded with it; nothing without it. */
  canvasThreads?: () => ToldState | null;
  /** Whether the discussions are within the person's reach; what comes in after that is dropped. */
  canRead: () => boolean;
};

export class LiveDiscussions {
  /** Whether each write and each read mark is told, an own one too, so that none has to be asked for. */
  isFollowing = $state(false);

  readonly #ports: LiveDiscussionsPorts;
  /** The count up to which everything was told or read, null before the first connection. */
  #knownCount: number | null = null;
  #ownUserId: Id | null = null;

  constructor(ports: LiveDiscussionsPorts) {
    this.#ports = ports;
  }

  /**
   * Without a connection: reads the numbers, and what the panel shows only when something was stored
   * since the last time (RT-03.8).
   */
  async look(): Promise<void> {
    const { summary, canRead } = this.#ports;
    await summary.read();
    const { discussionCount } = summary;
    // Joining, which may have come first, looks for itself.
    if (this.isFollowing || !canRead() || discussionCount === null) {
      return;
    }
    if (discussionCount !== this.#knownCount) {
      this.#knownCount = discussionCount;
      this.#tellStates((state) => state.readAgain(true));
    }
  }

  #tellStates(tell: (state: ToldState) => void): void {
    const { panel, canvasThreads } = this.#ports;
    for (const state of [panel(), canvasThreads?.() ?? null]) {
      if (state !== null) {
        tell(state);
      }
    }
  }

  take(news: LiveDiscussionNews): void {
    if (news === null) {
      this.isFollowing = false;
      return;
    }
    const { summary, canRead } = this.#ports;
    const knownCount = this.#knownCount;
    if (news.type === "discussion_read") {
      if (canRead()) {
        void summary.read();
        this.#tellStates((state) => state.takeReadMark(news.thread_id, news.last_read_number));
      }
      return;
    }
    const { discussion_count: count } = news;
    if (news.type === "joined") {
      this.isFollowing = true;
      this.#ownUserId = news.user_id;
      this.#knownCount = count;
      if (canRead()) {
        // A read mark has no count, so after a lost connection nobody can tell whether one was missed.
        void summary.read(knownCount === null ? count : undefined);
        this.#tellStates((state) => state.readAgain(count !== knownCount));
      }
      return;
    }
    if (knownCount === null || count <= knownCount) {
      return;
    }
    this.#knownCount = count;
    if (!canRead()) {
      return;
    }
    if (news.type === "discussion_count" || count > knownCount + 1) {
      void summary.read(count);
      this.#tellStates((state) => state.readAgain(true));
      return;
    }
    const isOwn = news.user_id === this.#ownUserId;
    // The numbers hang on what else is unread and on where the discussion was, which no event has. A
    // changed message may mention the person now, or no more, unless they changed it themself.
    if (news.kind !== "message_changed" || !isOwn) {
      void summary.read(count);
    }
    const isCanvasThread = summary.hasCanvasThread(news.thread_id);
    this.#tellStates((state) => state.takeEvent(news, isOwn, isCanvasThread));
  }
}
