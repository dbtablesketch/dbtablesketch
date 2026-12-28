// The pauses between the steps in which a picture of a large diagram is drawn (PF-04), so that nobody
// who goes on working notices it.

/**
 * Resolves when the page has nothing better to do. A hidden page has nobody waiting for it, and
 * browsers slow its idle time and timers down, so there it is only the next task.
 */
export function waitForIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (document.visibilityState === "hidden") {
      void waitForNextTask().then(resolve);
    } else if ("requestIdleCallback" in globalThis) {
      requestIdleCallback(() => resolve(), { timeout: 1000 });
    } else {
      setTimeout(resolve, 20);
    }
  });
}

/** A message and not a timer, which browsers hold back in a hidden page and after a few in a row. */
function waitForNextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** How fast one picture is drawn: in the page's idle moments until somebody waits for it. */
export class DrawingPace {
  readonly #waitForIdle: () => Promise<void>;
  #isHurried = false;
  /** Ends the pause that runs. */
  #endPause: (() => void) | null = null;

  constructor(waitUntilIdle: () => Promise<void> = waitForIdle) {
    this.#waitForIdle = waitUntilIdle;
  }

  /** Waited for before each step of the drawing. */
  readonly pause = async (): Promise<void> => {
    if (!this.#isHurried) {
      await new Promise<void>((resolve) => {
        this.#endPause = resolve;
        void this.#waitForIdle().then(resolve);
      });
      this.#endPause = null;
    }
    if (this.#isHurried) {
      await waitForNextTask();
    }
  };

  /** Somebody waits for the picture now: from here on each pause is only the next task. */
  hurry(): void {
    this.#isHurried = true;
    this.#endPause?.();
  }
}
