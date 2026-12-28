// The offer to undo a Resolve, which ends by itself (DS-04.4).

export const undoOfferMilliseconds = 10_000;

/** Runs something later and answers how to call it off. Tests have one that they set forward. */
export type RunLater = (run: () => void, milliseconds: number) => () => void;

export const runLaterByTimer: RunLater = (run, milliseconds) => {
  const timer = setTimeout(run, milliseconds);
  return () => clearTimeout(timer);
};

export class UndoOffer {
  isOpen = $state(false);
  readonly #runLater: RunLater;
  #callOff: (() => void) | null = null;

  constructor(runLater: RunLater) {
    this.#runLater = runLater;
  }

  /** Offers it from now on, for the whole time again when it was open. */
  open(): void {
    this.end();
    this.isOpen = true;
    this.#callOff = this.#runLater(() => this.end(), undoOfferMilliseconds);
  }

  end(): void {
    this.#callOff?.();
    this.#callOff = null;
    this.isOpen = false;
  }
}
