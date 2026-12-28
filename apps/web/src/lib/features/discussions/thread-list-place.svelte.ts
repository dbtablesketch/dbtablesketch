// Where the list of discussions stands: how far it is scrolled and how high its rows are. It outlives
// the list, so Back returns to the same place (DS-02.3).
import { rowAt } from "#lib/features/shell/virtual-window.ts";

import { threadListPadding, threadOffsets } from "./thread-list-window.ts";

export class ThreadListPlace {
  scrollTop = $state(0);
  viewHeight = $state(0);
  /** The discussion the keyboard was at last, whose row stays in the page. */
  keptThreadId = $state<string | null>(null);

  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- replaced whole, never changed
  #heights = $state.raw<ReadonlyMap<string, number>>(new Map());
  #width = 0;

  offsetsOf(threadIds: readonly string[]): number[] {
    return threadOffsets(threadIds, this.#heights);
  }

  /** Whether the rows have another width now, which wraps those that are not drawn anew too. */
  takeWidth(width: number): boolean {
    const isOther = this.#width !== width;
    this.#width = width;
    return isOther;
  }

  /**
   * Takes the heights of the drawn rows, and with `isAnew` forgets all others. Answers how far the
   * first row in view moved by it, so the list can be scrolled along and what is read stays in place.
   */
  takeHeights(
    drawnHeights: ReadonlyMap<string, number>,
    threadIds: readonly string[],
    isAnew: boolean,
  ): number {
    const isKnown = [...drawnHeights].every(
      ([threadId, height]) => this.#heights.get(threadId) === height,
    );
    if (isKnown && !isAnew) {
      return 0;
    }
    const offsetsBefore = this.offsetsOf(threadIds);
    const firstInView = rowAt(offsetsBefore, this.scrollTop - threadListPadding);
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- replaced whole, never changed
    this.#heights = new Map([...(isAnew ? [] : this.#heights), ...drawnHeights]);
    const offsets = this.offsetsOf(threadIds);
    return (offsets[firstInView] ?? 0) - (offsetsBefore[firstInView] ?? 0);
  }
}
