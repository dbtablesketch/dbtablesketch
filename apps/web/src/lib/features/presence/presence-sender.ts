// Tells the server where the person is (RT-02.2, RT-02.3, RT-02.7): at most 10 times a second, always
// the newest place, and nothing while nothing changed or nobody else is here. It reads the place only
// when it is due, so a pointer that moves costs next to nothing in between.
import type { LivePosition } from "@dbtablesketch/core-protocol";

import { isSame } from "#lib/state/is-same.ts";

import { stillPointerMilliseconds } from "./people-here.svelte.ts";
import { browserTimers, type PresenceTimers } from "./presence-timers.ts";

/** The time from one message to the next. */
export const sendEveryMilliseconds = 100;

/** The pointer on the screen, as its events have it. */
export type ScreenPoint = { clientX: number; clientY: number };

export type PresenceSenderOptions = {
  /** Where the person is now, with the pointer there, or without one on the canvas. */
  readPosition: (pointer: ScreenPoint | null) => LivePosition;
  send: (position: LivePosition) => void;
  timers?: PresenceTimers;
};

/** What the server has of a connection that has said nothing. */
const unsaidPosition: LivePosition = {
  cursor: null,
  selection: [],
  code_selection: null,
  code_revision: null,
  view: null,
  place: "canvas",
  is_presenting: false,
  following: null,
};

export class PresenceSender {
  readonly #options: PresenceSenderOptions;
  readonly #timers: PresenceTimers;
  #isSomebodyHere = false;
  #pointer: ScreenPoint | null = null;
  #stillTimer: ReturnType<typeof setTimeout> | null = null;
  #sendTimer: ReturnType<typeof setTimeout> | null = null;
  #sentPosition = unsaidPosition;
  #sentAt = -Infinity;

  constructor(options: PresenceSenderOptions) {
    this.#options = options;
    this.#timers = options.timers ?? browserTimers;
  }

  /** A new connection, which the server knows nothing of. */
  startAnew(): void {
    this.#sentPosition = unsaidPosition;
    this.noteChange();
  }

  /** Whether there is anybody to tell. Whoever comes first is told at once where the person is. */
  setSomebodyHere(isSomebodyHere: boolean): void {
    if (isSomebodyHere === this.#isSomebodyHere) {
      return;
    }
    this.#isSomebodyHere = isSomebodyHere;
    if (isSomebodyHere) {
      this.noteChange();
    } else {
      this.#cancelSending();
    }
  }

  /** The pointer moved over the canvas, or is not there any more (null). */
  movePointer(pointer: ScreenPoint | null): void {
    if (pointer === null && this.#pointer === null) {
      return;
    }
    this.#pointer = pointer;
    if (this.#stillTimer !== null) {
      this.#timers.clearTimer(this.#stillTimer);
      this.#stillTimer = null;
    }
    if (pointer !== null) {
      this.#stillTimer = this.#timers.setTimer(
        () => this.movePointer(null),
        stillPointerMilliseconds,
      );
    }
    this.noteChange();
  }

  /** Something of the person's place may be new. */
  noteChange(): void {
    if (!this.#isSomebodyHere || this.#sendTimer !== null) {
      return;
    }
    const waited = this.#timers.now() - this.#sentAt;
    this.#sendTimer = this.#timers.setTimer(
      () => this.#sendNow(),
      Math.max(0, sendEveryMilliseconds - waited),
    );
  }

  stop(): void {
    this.#isSomebodyHere = false;
    this.movePointer(null);
    this.#cancelSending();
  }

  #sendNow(): void {
    this.#sendTimer = null;
    const position = this.#options.readPosition(this.#pointer);
    if (isSame(position, this.#sentPosition)) {
      return;
    }
    this.#sentPosition = position;
    this.#sentAt = this.#timers.now();
    this.#options.send(position);
  }

  #cancelSending(): void {
    if (this.#sendTimer !== null) {
      this.#timers.clearTimer(this.#sendTimer);
      this.#sendTimer = null;
    }
  }
}
