// Which rows of a long list of changes are in the page (PF-01.3): those near the view, with their
// heights measured once they are drawn. Shared by compare mode's list and the review of changes.
import { tick } from "svelte";

import { listOffsets, listWindow, type ListWindow } from "./change-list-rows.ts";

export class WindowedRows<Row extends { key: string }> {
  readonly #rows: () => readonly Row[];
  #scroller: HTMLElement | null = null;
  #scrollTop = $state(0);
  #viewHeight = $state(0);
  // Not reactive itself: `#heightsVersion` is.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #measuredHeights = new Map<string, number>();
  #heightsVersion = $state(0);
  readonly #rowObserver: ResizeObserver | null;

  readonly #offsets: number[] = $derived.by(() => {
    void this.#heightsVersion;
    return listOffsets(this.#rows(), this.#measuredHeights);
  });
  readonly drawn: ListWindow = $derived.by(() =>
    listWindow(this.#offsets, this.#scrollTop, this.#viewHeight),
  );
  readonly drawnRows: Row[] = $derived.by(() =>
    this.#rows().slice(this.drawn.start, this.drawn.end),
  );

  constructor(rows: () => readonly Row[]) {
    this.#rows = rows;
    this.#rowObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver((entries) => this.#keepHeights(entries));
  }

  #keepHeights(entries: readonly ResizeObserverEntry[]): void {
    let hasChanged = false;
    for (const { target } of entries) {
      const rowKey = (target as HTMLElement).dataset.rowKey;
      const height = target.getBoundingClientRect().height;
      if (rowKey && height > 0 && this.#measuredHeights.get(rowKey) !== height) {
        this.#measuredHeights.set(rowKey, height);
        hasChanged = true;
      }
    }
    if (hasChanged) {
      this.#heightsVersion += 1;
    }
  }

  /** Measures a drawn row (an attachment), so the space for the rows not drawn stays right. */
  readonly measured = (element: HTMLElement) => {
    this.#rowObserver?.observe(element);
    return () => this.#rowObserver?.unobserve(element);
  };

  /** Follows the size of the element that scrolls, until the returned function is called. */
  observe(scroller: HTMLElement): () => void {
    this.#scroller = scroller;
    const viewObserver = new ResizeObserver(() => (this.#viewHeight = scroller.clientHeight));
    viewObserver.observe(scroller);
    this.#viewHeight = scroller.clientHeight;
    return () => {
      viewObserver.disconnect();
      this.#rowObserver?.disconnect();
      this.#scroller = null;
    };
  }

  /** Called when the list has scrolled. */
  followScroll(): void {
    this.#scrollTop = this.#scroller?.scrollTop ?? 0;
  }

  /** Scrolls to a row by its position in the rows, also one that is not drawn. */
  async bringIntoView(position: number): Promise<void> {
    const row = this.#rows()[position];
    if (!this.#scroller || !row) {
      return;
    }
    if (position < this.drawn.start || position >= this.drawn.end) {
      this.#scroller.scrollTop = Math.max(0, this.#offsets[position]! - this.#viewHeight / 2);
      this.followScroll();
      await tick();
    }
    this.#scroller
      ?.querySelector(`[data-row-key="${CSS.escape(row.key)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }
}
