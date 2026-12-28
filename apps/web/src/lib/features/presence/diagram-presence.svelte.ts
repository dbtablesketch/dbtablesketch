// Who is here in the open diagram, for the editor (RT-02): what the live connection says of the others
// goes to PeopleHere, and where this person is goes to the connection. The editor makes one with its
// live connection; the canvas tells it of the pointer.
import type {
  LiveJoinedMessage,
  LivePeopleMessage,
  LivePosition,
} from "@dbtablesketch/core-protocol";

import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { ViewportState } from "#lib/state/viewport-state.svelte.ts";

import { PeopleHere } from "./people-here.svelte.ts";
import { presenceMessages } from "./presence-messages.ts";
import { PresenceSender, type ScreenPoint } from "./presence-sender.ts";
import type { PresentPerson } from "./present-people-list.ts";
import { selectionToSend } from "./sent-selection.ts";

/** Says which point of the diagram is under the pointer; null when it is not over the canvas. */
export type PointOnCanvas = (pointer: ScreenPoint) => { x: number; y: number } | null;

export type DiagramPresenceOptions = {
  send: (position: LivePosition) => void;
  selection: SelectionState;
  viewport: ViewportState;
  /** Whether nothing lies over the whole canvas, such as the docs. */
  isCanvasUncovered: () => boolean;
  /** Runs `show` with a canvas on the page. */
  withCanvas: (show: () => void) => Promise<void>;
};

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

export class DiagramPresence {
  readonly others = new PeopleHere();
  readonly #options: DiagramPresenceOptions;
  readonly #sender: PresenceSender;
  /** Set while a canvas is on the page. */
  #pointOnCanvas = $state.raw<PointOnCanvas | null>(null);
  readonly #stopFollowing: () => void;

  constructor(options: DiagramPresenceOptions) {
    this.#options = options;
    this.#sender = new PresenceSender({
      readPosition: (pointer) => this.#readPosition(pointer),
      send: options.send,
    });
    this.#stopFollowing = $effect.root(() => {
      $effect(() => {
        const { selection, viewport } = options;
        void [selection.selectedIds, selection.selectedColumnId, selection.selectedRelationshipId];
        void [viewport.x, viewport.y, viewport.zoom, viewport.width, viewport.height];
        void this.#isCanvasSeen;
        this.#sender.noteChange();
      });
    });
    document.addEventListener("visibilitychange", this.#leaveWhenHidden);
  }

  /** What the server says of who is here; null when the connection is gone. */
  take(message: LiveJoinedMessage | LivePeopleMessage | null): void {
    if (message === null) {
      this.others.clear();
    } else {
      this.others.take(message);
      if (message.type === "joined") {
        this.#sender.startAnew();
      }
    }
    this.#sender.setSomebodyHere(this.others.people.length > 0);
  }

  /** The canvas is on the page, until the returned function is called. */
  attachCanvas(pointOnCanvas: PointOnCanvas): () => void {
    this.#pointOnCanvas = pointOnCanvas;
    return () => {
      if (this.#pointOnCanvas === pointOnCanvas) {
        this.#pointOnCanvas = null;
        this.movePointer(null);
      }
    };
  }

  movePointer(pointer: ScreenPoint | null): void {
    this.#sender.movePointer(pointer);
  }

  /** Why there is nothing to go to; null when there is (RT-02.5). */
  readonly whyNotShown = ({ userId }: PresentPerson): string | null =>
    this.others.peopleAtCanvas.includes(userId) ? null : presenceMessages.notAtCanvas;

  /** Moves the canvas to what the person sees now, once (RT-02.5). */
  readonly showPerson = ({ userId }: PresentPerson): void => {
    const view = this.others.viewOf(userId);
    if (view !== null) {
      const area = { x: view.x, y: view.y, w: view.width, h: view.height };
      void this.#options.withCanvas(() => this.#options.viewport.showArea(area));
    }
  };

  close(): void {
    this.#stopFollowing();
    document.removeEventListener("visibilitychange", this.#leaveWhenHidden);
    this.#sender.stop();
    this.others.clear();
  }

  get #isCanvasSeen(): boolean {
    return this.#pointOnCanvas !== null && this.#options.isCanvasUncovered();
  }

  #readPosition(pointer: ScreenPoint | null): LivePosition {
    const { selection, viewport } = this.#options;
    const isCanvasSeen = this.#isCanvasSeen && viewport.width > 0 && viewport.height > 0;
    const point = isCanvasSeen && pointer !== null ? this.#pointOnCanvas!(pointer) : null;
    const view = viewport.viewRect();
    return {
      cursor: point && { x: roundTo(point.x, 0.5), y: roundTo(point.y, 0.5) },
      selection: selectionToSend(selection),
      code_selection: null,
      code_revision: null,
      view: isCanvasSeen
        ? {
            x: Math.round(view.x),
            y: Math.round(view.y),
            width: Math.round(view.w),
            height: Math.round(view.h),
          }
        : null,
    };
  }

  readonly #leaveWhenHidden = (): void => {
    if (document.visibilityState === "hidden") {
      this.movePointer(null);
    }
  };
}
