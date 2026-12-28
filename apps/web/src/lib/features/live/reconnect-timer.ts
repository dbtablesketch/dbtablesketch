// When a lost connection is opened again (RT-04.5): after 1 second, doubling to 30, and at once when
// the browser says it is online. A hidden tab goes on as any other.

type TimerHandle = ReturnType<typeof setTimeout>;

export type ReconnectTimerOptions = {
  /** Opens the connection again. */
  connect: () => void;
  /** What says `online`; the browser's window, and replaced in tests. */
  onlineEvents?: EventTarget;
  setTimer?: (run: () => void, delayMilliseconds: number) => TimerHandle;
  clearTimer?: (timer: TimerHandle) => void;
};

export const firstDelayMilliseconds = 1_000;
export const longestDelayMilliseconds = 30_000;

export class ReconnectTimer {
  readonly #connect: () => void;
  readonly #onlineEvents: EventTarget;
  readonly #setTimer: (run: () => void, delayMilliseconds: number) => TimerHandle;
  readonly #clearTimer: (timer: TimerHandle) => void;
  #timer: TimerHandle | null = null;
  /** The tries since a connection worked. */
  #tryCount = 0;
  #isTrying = false;
  /** The browser came online during a try, which may have begun without a network. */
  #cameOnline = false;

  constructor(options: ReconnectTimerOptions) {
    this.#connect = options.connect;
    this.#onlineEvents = options.onlineEvents ?? globalThis;
    this.#setTimer =
      options.setTimer ?? ((run, delayMilliseconds) => setTimeout(run, delayMilliseconds));
    this.#clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));
    this.#onlineEvents.addEventListener("online", this.#connectNowOnline);
  }

  /** Connects when it is time for the next try. */
  connectLater(): void {
    this.cancel();
    if (this.#cameOnline) {
      this.#tryNow();
      return;
    }
    const delay = Math.min(firstDelayMilliseconds * 2 ** this.#tryCount, longestDelayMilliseconds);
    this.#tryCount += 1;
    this.#timer = this.#setTimer(() => {
      this.#timer = null;
      this.#tryNow();
    }, delay);
  }

  /** Connects at once the first time, and later when the time before did not help. */
  connectSoon(): void {
    if (this.#tryCount > 0) {
      this.connectLater();
      return;
    }
    this.#tryCount = 1;
    this.#tryNow();
  }

  /** The connection works, so the next loss begins with the shortest time again. */
  worked(): void {
    this.#tryCount = 0;
    this.#isTrying = false;
    this.#cameOnline = false;
  }

  /** Forgets the next try. */
  cancel(): void {
    if (this.#timer !== null) {
      this.#clearTimer(this.#timer);
      this.#timer = null;
    }
  }

  stop(): void {
    this.cancel();
    this.#onlineEvents.removeEventListener("online", this.#connectNowOnline);
  }

  #tryNow(): void {
    this.#isTrying = true;
    this.#cameOnline = false;
    this.#connect();
  }

  readonly #connectNowOnline = (): void => {
    if (this.#timer !== null) {
      this.cancel();
      this.#tryCount = 0;
      this.#tryNow();
    } else if (this.#isTrying) {
      this.#tryCount = 0;
      this.#cameOnline = true;
    }
  };
}
