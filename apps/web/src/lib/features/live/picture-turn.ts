// Who sends the thumbnail and the share image of a live diagram (RT-07.8): whoever changed it last,
// 10 seconds after the last change, so that ten people do not send ten of each. Every editor knows
// that from the changes that come in, and nobody has to be asked.
//
// Until somebody else is here or their change comes in, the person counts as alone and each confirmed
// change is told at once, as a save is. The wait is only about who sends the pictures: they are drawn in
// steps that nobody notices (PF-04.1). Nobody takes the turn of somebody who closes the tab within the
// 10 seconds: the next change sends the pictures, as after an upload that failed.
import type { ReconnectTimerOptions } from "./reconnect-timer.ts";

/** How long nobody may change anything before the pictures are sent. */
export const quietMilliseconds = 10_000;

/** The longest wait while one person goes on changing and nobody else does. */
export const longestWaitMilliseconds = 60_000;

/**
 * - `now`: they can be sent.
 * - `later`: there is no connection, and somebody else may have changed something since.
 * - `never`: the person may not send them any more.
 */
export type PictureMoment = "now" | "later" | "never";

export type PictureTurnOptions = {
  /** Sends the pictures of the diagram as it is now. */
  send: () => void;
  moment: () => PictureMoment;
} & Pick<ReconnectTimerOptions, "setTimer" | "clearTimer">;

type TimerHandle = ReturnType<typeof setTimeout>;

export class PictureTurn {
  readonly #send: () => void;
  readonly #moment: () => PictureMoment;
  readonly #setTimer: NonNullable<PictureTurnOptions["setTimer"]>;
  readonly #clearTimer: NonNullable<PictureTurnOptions["clearTimer"]>;
  /** Whether somebody else was here or has changed the diagram since it was opened. */
  #hasMetOthers = false;
  /** Runs once nobody has changed anything for a while. */
  #quietTimer: TimerHandle | null = null;
  /** Runs although the person goes on. */
  #longestTimer: TimerHandle | null = null;

  constructor(options: PictureTurnOptions) {
    this.#send = options.send;
    this.#moment = options.moment;
    this.#setTimer =
      options.setTimer ?? ((run, delayMilliseconds) => setTimeout(run, delayMilliseconds));
    this.#clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));
  }

  /** Whether this person is to send pictures that are not sent yet. */
  get isWaiting(): boolean {
    return this.#quietTimer !== null;
  }

  /** Somebody else has the diagram open, or this person has it in another tab. */
  meetOthers(): void {
    this.#hasMetOthers = true;
  }

  /** The server stored a change of somebody else's, or of another tab's. */
  changedByOther(): void {
    this.#hasMetOthers = true;
    this.stop();
  }

  /** The server stored a change of this editor's. */
  changedHere(): void {
    if (this.#hasMetOthers) {
      this.#wait();
      this.#longestTimer ??= this.#setTimer(() => this.#due(), longestWaitMilliseconds);
    }
  }

  /** The server has every change of this editor's. */
  confirmed(): void {
    if (!this.#hasMetOthers) {
      this.#send();
    }
  }

  /** The person leaves the editor: what waits is sent now, when it can be. */
  finish(): void {
    if (this.isWaiting) {
      this.stop();
      if (this.#moment() === "now") {
        this.#send();
      }
    }
  }

  /** Nothing waits any more. */
  stop(): void {
    for (const timer of [this.#quietTimer, this.#longestTimer]) {
      if (timer !== null) {
        this.#clearTimer(timer);
      }
    }
    this.#quietTimer = null;
    this.#longestTimer = null;
  }

  #wait(): void {
    if (this.#quietTimer !== null) {
      this.#clearTimer(this.#quietTimer);
    }
    this.#quietTimer = this.#setTimer(() => this.#due(), quietMilliseconds);
  }

  #due(): void {
    this.stop();
    const moment = this.#moment();
    if (moment === "now") {
      this.#send();
    } else if (moment === "later") {
      this.#wait();
    }
  }
}
