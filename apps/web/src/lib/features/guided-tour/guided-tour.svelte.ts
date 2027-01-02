// Where somebody is in the guided tour (NV-10.5). It is kept nowhere, so the tour begins at the first
// step each time.
import type { TourStep } from "./tour-steps.ts";

export class GuidedTour {
  readonly steps: readonly TourStep[];
  readonly #onFinish: () => void;
  #stepIndex = $state(0);
  #hasEnded = $state(false);

  /** `onFinish` is called when it ends with Finish, and not when it is skipped. */
  constructor(steps: readonly TourStep[], onFinish: () => void = () => {}) {
    this.steps = steps;
    this.#onFinish = onFinish;
  }

  /** Null once the tour was finished or skipped. */
  get step(): TourStep | null {
    return this.#hasEnded ? null : (this.steps[this.#stepIndex] ?? null);
  }

  /** From 1, as it is shown. */
  get stepNumber(): number {
    return this.#stepIndex + 1;
  }

  get isFirstStep(): boolean {
    return this.#stepIndex === 0;
  }

  get isLastStep(): boolean {
    return this.#stepIndex === this.steps.length - 1;
  }

  get hasEnded(): boolean {
    return this.#hasEnded;
  }

  start() {
    this.#stepIndex = 0;
    this.#hasEnded = false;
  }

  /** Stays at the last step, which only `finish` and `skip` leave. */
  next() {
    if (!this.#hasEnded && !this.isLastStep) {
      this.#stepIndex += 1;
    }
  }

  back() {
    if (!this.#hasEnded && !this.isFirstStep) {
      this.#stepIndex -= 1;
    }
  }

  /** Ends the tour at any step. */
  skip() {
    this.#hasEnded = true;
  }

  /** Ends it at the last step. */
  finish() {
    if (this.isLastStep) {
      this.#hasEnded = true;
      this.#onFinish();
    }
  }
}
