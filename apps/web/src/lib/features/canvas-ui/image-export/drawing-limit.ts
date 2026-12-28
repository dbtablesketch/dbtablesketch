// How long one picture may take (PF-04.4). One that takes longer is given up, so a step that never
// answers keeps nobody from leaving the editor and holds no later picture up.

type TimerHandle = ReturnType<typeof setTimeout>;

/** Replaced in tests. */
export type DrawingTimer = {
  setTimer: (run: () => void, delayMilliseconds: number) => TimerHandle;
  clearTimer: (timer: TimerHandle) => void;
};

/** What a drawing is given to go on step by step, until it is given up. */
export type DrawingSteps = {
  /** Waited for before each step; fails when the picture is not wanted any more. */
  pause: () => Promise<void>;
  /** Aborted when the picture is given up, for what runs apart from the steps. */
  signal: AbortSignal;
};

/** The longest time from the first reading of a picture until its file is written. */
export const drawingLimitMilliseconds = 60_000;

const pageTimer: DrawingTimer = {
  setTimer: (run, delayMilliseconds) => setTimeout(run, delayMilliseconds),
  clearTimer: (timer) => clearTimeout(timer),
};

/**
 * Draws one picture; `pause` is the pause before its steps. Fails after 60 seconds, whatever the
 * drawing waits for then: its next step fails too, and what it still answers is dropped.
 */
export async function drawWithinLimit<Picture>(
  draw: (steps: DrawingSteps) => Promise<Picture>,
  pause: () => Promise<void>,
  { setTimer, clearTimer }: DrawingTimer = pageTimer,
): Promise<Picture> {
  const givingUp = new AbortController();
  const { signal } = givingUp;
  let timer: TimerHandle | null = null;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimer(() => {
      const reason = new Error("The picture took too long.");
      givingUp.abort(reason);
      reject(reason);
    }, drawingLimitMilliseconds);
  });
  const pauseUnlessGivenUp = async () => {
    signal.throwIfAborted();
    await pause();
    signal.throwIfAborted();
  };
  try {
    return await Promise.race([draw({ pause: pauseUnlessGivenUp, signal }), limit]);
  } finally {
    if (timer !== null) {
      clearTimer(timer);
    }
  }
}
