// The clock of who is here, which the tests replace.
export type PresenceTimers = {
  setTimer: (run: () => void, delayMilliseconds: number) => ReturnType<typeof setTimeout>;
  clearTimer: (timer: ReturnType<typeof setTimeout>) => void;
  /** Milliseconds that only go up. */
  now: () => number;
};

export const browserTimers: PresenceTimers = {
  setTimer: (run, delayMilliseconds) => setTimeout(run, delayMilliseconds),
  clearTimer: (timer) => clearTimeout(timer),
  now: () => performance.now(),
};
