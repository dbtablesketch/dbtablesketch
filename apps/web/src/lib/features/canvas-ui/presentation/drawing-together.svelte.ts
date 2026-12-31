// Drawing together while presenting (RT-09), for the editor: the toggle, what is sent while it is on,
// and what the others share. It comes with the live connection's code.
import type {
  Id,
  LiveDrawingRefusedMessage,
  LiveDrawingsMessage,
} from "@dbtablesketch/core-protocol";

import { untrack } from "svelte";

import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";
import type { PresenceTimers } from "#lib/features/presence/presence-timers.ts";

import { DrawingSender, type SentDrawn } from "./drawing-sender.ts";
import type { DrawingSharing } from "./drawing-sharing.ts";
import type { PresentationDrawing } from "./presentation-drawing.svelte.ts";
import { type FrameClock, SharedDrawings } from "./shared-drawings.svelte.ts";

export type DrawingTogetherOptions = {
  /** One's own drawings. */
  drawing: PresentationDrawing;
  isPresenting: () => boolean;
  /** False when it could not go out now. */
  send: (drawn: SentDrawn) => boolean;
  personOf: (connectionId: Id) => PresentPerson | null;
  timers?: PresenceTimers;
  frames?: FrameClock;
};

export class DrawingTogether implements DrawingSharing {
  isOn = $state(false);
  tooManyDrawings = $state(false);
  readonly others: SharedDrawings;
  readonly sharerNames = $derived.by(() => this.others.sharers.map(({ name }) => name));
  readonly #sender: DrawingSender;
  readonly #stopReactions: () => void;

  constructor(options: DrawingTogetherOptions) {
    const { drawing, isPresenting, send, personOf, timers, frames } = options;
    this.others = new SharedDrawings({ personOf, timers, frames });
    this.#sender = new DrawingSender({
      drawing,
      send,
      onRefusedChange: (isSomethingRefused) => (this.tooManyDrawings = isSomethingRefused),
      timers,
    });
    this.#stopReactions = $effect.root(() => {
      // Off whenever presenting starts (RT-09.1).
      $effect(() => {
        const isPresentingNow = isPresenting();
        untrack(() => this.notePresenting(isPresentingNow));
      });
      $effect(() => {
        if (!this.isOn) {
          return;
        }
        const { draftStroke } = drawing;
        void [drawing.strokes, drawing.laserTrail, drawing.color, drawing.laserSize];
        void [draftStroke?.points, draftStroke?.points.length];
        untrack(() => this.noteDrawing());
      });
    });
  }

  /** Whether the person presents may be new. */
  notePresenting(isPresenting: boolean): void {
    if (!isPresenting) {
      this.#turn(false);
    }
  }

  /** Something of one's own drawings may be new. */
  noteDrawing(): void {
    this.#sender.noteChange();
  }

  readonly onToggle = (): void => this.#turn(!this.isOn);

  /** The server has heard whether the person presents; false also for a new connection. */
  setKnownToPresent(isKnownToPresent: boolean): void {
    this.#sender.setKnownToPresent(isKnownToPresent);
    if (!isKnownToPresent) {
      this.others.clear();
    }
  }

  setSomebodyHere(isSomebodyHere: boolean): void {
    this.#sender.setSomebodyHere(isSomebodyHere);
  }

  take(message: LiveDrawingsMessage | LiveDrawingRefusedMessage): void {
    if (message.type === "drawings") {
      this.others.take(message);
    } else {
      this.#sender.takeRefusal(message);
    }
  }

  close(): void {
    this.#stopReactions();
    this.#sender.stop();
    this.others.clear();
  }

  #turn(isOn: boolean): void {
    if (isOn !== this.isOn) {
      this.isOn = isOn;
      this.#sender.setOn(isOn);
    }
  }
}
