// What is open beside a pin of the editor's canvas (DS-12.1): one thread, or the list of those at one
// spot. The thread itself is in the state that the Threads tab has too (DS-12.2). It is there with the
// editor; the bubble is loaded when a pin is first opened (DS-13.6).
import type { DiscussionsState } from "#lib/features/discussions/discussions-state.svelte.ts";
import type { ThreadState } from "#lib/features/discussions/thread-state.svelte.ts";
import type { StartedThread } from "#lib/server-api/discussions-client.ts";

import type { Place } from "./pin-places.ts";

export type OpenCanvasThreadPorts = {
  /** The state of the canvas threads, null until it is loaded. */
  threads: () => DiscussionsState | null;
  /** Loads that state and the bubble; false when they did not come. */
  load: () => Promise<boolean>;
  /** Takes the field for a new thread away. What was typed in it stays. */
  closeNewThread: () => void;
  /** Opens a thread in the Threads tab. */
  showInTab: (threadId: string) => void;
  /** Calls back once the page has a canvas. */
  whenCanvasShown: (then: () => void) => void;
  tellNotLoaded: () => void;
};

export class OpenCanvasThread {
  /** The threads at one spot, of which one can be chosen, null while they are not listed. */
  gatheredIds = $state.raw<readonly string[] | null>(null);
  /** Where the open pin was last, which counts once the canvas has it no more. */
  lastSpot = $state.raw<Place | null>(null);
  /** The thread whose pin the canvas is to move to, null once it has. */
  threadIdToShow = $state.raw<string | null>(null);

  /** Whether the menu of the thread is to be open with it, until it is. */
  isMenuWanted = $state(false);

  readonly #ports: OpenCanvasThreadPorts;
  /** Counts what was asked for, since only the last one opens once the bubble is loaded. */
  #askedCount = 0;

  constructor(ports: OpenCanvasThreadPorts) {
    this.#ports = ports;
  }

  get thread(): ThreadState | null {
    return this.#ports.threads()?.threadBesidePin ?? null;
  }

  /** The threads that the bubble has, the open one or those that are listed. */
  get threadIds(): readonly string[] {
    const { thread } = this;
    return this.gatheredIds ?? (thread === null ? [] : [thread.id]);
  }

  get isOpen(): boolean {
    return this.threadIds.length > 0;
  }

  /** Opens the thread of a pin, or lists them when it has several. */
  openPin(threadIds: readonly string[]): Promise<void> {
    const [threadId, ...otherIds] = threadIds;
    if (threadId === undefined || otherIds.length === 0) {
      return threadId === undefined ? Promise.resolve() : this.open(threadId);
    }
    return this.#openOnceLoaded((threads) => {
      threads.closeBesidePin();
      this.gatheredIds = threadIds;
    });
  }

  open(threadId: string): Promise<void> {
    return this.#openOnceLoaded((threads) => void threads.showBesidePin(threadId));
  }

  /** Opens the thread of a pin with its menu, which is the one in the bubble (D36). */
  async openMenu(threadIds: readonly string[]): Promise<void> {
    await this.openPin(threadIds);
    this.isMenuWanted = this.thread !== null && this.thread.id === threadIds[0];
  }

  /** Opens a thread that was just stored, where its field was. */
  openStarted(started: StartedThread): void {
    void this.#openOnceLoaded((threads) => threads.showStartedBesidePin(started));
  }

  /** Moves the canvas to the pin of a thread (DS-12.5). */
  showPin(threadId: string): void {
    this.#ports.whenCanvasShown(() => (this.threadIdToShow = threadId));
  }

  /** Moves the canvas to the pin and opens the thread there, as its link does (DS-12.6). */
  openAtPin(threadId: string): void {
    this.showPin(threadId);
    this.#ports.whenCanvasShown(() => void this.open(threadId));
  }

  /** Goes on in the Threads tab, where the canvas has no room or the thread no place (DS-12.3). */
  moveToTab(): void {
    const { thread } = this;
    if (thread !== null) {
      // The tab has the same state before the bubble gives it up, with Undo and what is on its way.
      this.#ports.showInTab(thread.id);
      this.close();
    }
  }

  /** What was typed stays, and is there again when the thread is opened. */
  close(): void {
    this.#askedCount += 1;
    this.gatheredIds = null;
    this.isMenuWanted = false;
    this.#ports.threads()?.closeBesidePin();
  }

  async #openOnceLoaded(show: (threads: DiscussionsState) => void): Promise<void> {
    this.#askedCount += 1;
    const askedNumber = this.#askedCount;
    const isLoaded = await this.#ports.load();
    const threads = this.#ports.threads();
    if (askedNumber !== this.#askedCount) {
      return;
    }
    if (!isLoaded || threads === null) {
      this.#ports.tellNotLoaded();
      return;
    }
    this.#ports.closeNewThread();
    this.gatheredIds = null;
    this.isMenuWanted = false;
    this.lastSpot = null;
    show(threads);
  }
}
