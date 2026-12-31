// Moving, connecting and freeing the pins of the editor's canvas threads (DS-13.3): by a drag, and by
// Connect to and Disconnect in the menu of a thread. A pin shows at its new place at once and goes back
// when the server refuses it. It is no change of the diagram, so it is no undo step. It is there with the
// editor; what the canvas knows of places comes from the layer of the pins, while that is on the page.
import { SvelteMap } from "svelte/reactivity";

import type { AttachMode, TellOfAttaching } from "#lib/features/discussions/attach-mode.svelte.ts";
import { anchorNotFoundCode } from "#lib/features/discussions/discussion-problem.ts";
import type { FindObject } from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionSummary } from "#lib/features/discussions/discussion-summary.svelte.ts";
import type { OpenedDiscussions } from "#lib/features/discussions/open-discussions.ts";
import type { ThreadState } from "#lib/features/discussions/thread-state.svelte.ts";
import type { DiscussedObjectId } from "#lib/server-api/discussions-client.ts";

import type { PointerPlace } from "./pin-drag.ts";
import { placeOfPin, spotOfPin, type Box, type NewPin, type Place } from "./pin-places.ts";
import { SeenSpots } from "./seen-spots.ts";

/** What the canvas knows of places, in diagram units. */
export type PlacesOnCanvas = {
  /** Where the pin of a thread is, null without one. */
  spotOfThread: (threadId: string) => Place | null;
  /** Null for an object that is not drawn, as a group without tables. */
  boxOfObject: (objectId: string) => Box | null;
  /** Null outside of the canvas. */
  spotAt: (place: PointerPlace) => Place | null;
  /** What a pin put there is connected to, and its place on that. */
  pinAt: (spot: Place) => NewPin;
  viewCenter: () => Place;
};

export type PinMovesPorts = {
  /** The state of the canvas threads and their words, loaded with the first move; null when it did not come. */
  load: () => Promise<Pick<OpenedDiscussions, "canvasThreads" | "canvasThreadWords"> | null>;
  opened: () =>
    | (Pick<OpenedDiscussions, "canvasThreads"> & {
        /** Whose own choice of an object ends when one is chosen for a pin. */
        discussions: { attachMode: Pick<AttachMode, "cancel"> };
      })
    | null;
  summary: Pick<DiscussionSummary, "showMoved">;
  findObject: FindObject;
  /** Calls back once the page has a canvas. */
  whenCanvasShown: (then: () => void) => void;
  tell: TellOfAttaching;
  tellNotLoaded: () => void;
};

export class PinMoves {
  /** The thread whose pin is being dragged, null while none is. */
  draggedThreadId = $state<string | null>(null);
  readonly seenSpots = new SeenSpots();

  readonly #ports: PinMovesPorts;
  #canvas: PlacesOnCanvas | null = null;
  /** What waits for the layer of the pins, which is loaded after the canvas is there. */
  #waiting: ((canvas: PlacesOnCanvas) => void) | null = null;
  /** The last move of each thread, since they have to reach the server in their order. */
  readonly #lastMoves = new SvelteMap<string, Promise<void>>();

  constructor(ports: PinMovesPorts) {
    this.#ports = ports;
  }

  /** Whether a table or a group is being chosen for a pin. */
  get isConnecting(): boolean {
    return (this.#ports.opened()?.canvasThreads.attachMode.thread ?? null) !== null;
  }

  /** Whether the layer of the pins is on the page, which notes where they are seen. */
  get hasCanvas(): boolean {
    return this.#canvas !== null;
  }

  /** Takes what the canvas knows, until it is called back. */
  useCanvas(canvas: PlacesOnCanvas): () => void {
    this.#canvas = canvas;
    this.#waiting?.(canvas);
    this.#waiting = null;
    return () => {
      if (this.#canvas === canvas) {
        this.#canvas = null;
      }
    };
  }

  /** Lets the person choose a table or a group, on the canvas or in the Tables list. */
  startConnecting(thread: ThreadState): void {
    this.#ports.whenCanvasShown(() => {
      const opened = this.#ports.opened();
      opened?.discussions.attachMode.cancel();
      opened?.canvasThreads.attachMode.start(thread);
    });
  }

  /** What a click there connects a pin to, null for nothing. */
  objectAt(place: PointerPlace): DiscussedObjectId | null {
    const spot = this.#canvas?.spotAt(place) ?? null;
    const anchor = spot === null ? undefined : this.#canvas?.pinAt(spot).anchor;
    return anchor === undefined || anchor.kind === "diagram" ? null : anchor;
  }

  /** A note connects nothing (D36), and on what is not drawn a pin would not be seen. */
  canConnectTo({ kind, id }: DiscussedObjectId): boolean {
    return kind !== "note" && (this.#canvas?.boxOfObject(id) ?? null) !== null;
  }

  /** Connects a pin where the click was, or without one at the top right corner. */
  async connect(
    threadId: string,
    object: DiscussedObjectId,
    clickedPlace: PointerPlace | null,
  ): Promise<void> {
    const box = this.#canvas?.boxOfObject(object.id) ?? null;
    if (box === null) {
      return;
    }
    const spot = clickedPlace && (this.#canvas?.spotAt(clickedPlace) ?? null);
    const place = spot === null ? { x: box.width, y: 0 } : placeOfPin(spot, box);
    // Whole on the object, whatever was rounded.
    const pin = placeOfPin(spotOfPin(place, box), box);
    await this.move(threadId, { anchor: { kind: object.kind, id: object.id }, pin }, true);
  }

  /** Frees a pin, which stays where it is. Without a spot it is put in the middle of the view. */
  disconnect(threadId: string): void {
    this.#withCanvas((canvas) => {
      const pin = canvas.spotOfThread(threadId) ?? canvas.viewCenter();
      void this.move(threadId, { anchor: { kind: "diagram" }, pin }, true);
    });
  }

  /**
   * Puts a pin somewhere else. Moved again before that is stored, only the last place counts.
   * `isTold` says in words what came of it, as after a choice in a menu; a refusal is always told.
   */
  move(threadId: string, place: NewPin, isTold = false): Promise<void> {
    const shown = this.#ports.summary.showMoved(threadId, place);
    const before = this.#lastMoves.get(threadId);
    const storing = (async () => {
      await before;
      if (!shown.isNewest()) {
        return;
      }
      const isStored = await this.#store(threadId, place, isTold);
      if (isStored) {
        shown.stored();
      } else {
        shown.takeBack();
      }
    })();
    this.#lastMoves.set(threadId, storing);
    return storing;
  }

  tellProblem(sentence: string): void {
    this.#ports.tell(sentence, true);
  }

  async #store(threadId: string, { anchor, pin }: NewPin, isTold: boolean): Promise<boolean> {
    const { load, findObject, tell, tellNotLoaded } = this.#ports;
    const opened = await load();
    if (opened === null) {
      tellNotLoaded();
      return false;
    }
    const { attached, detached, objectGone } = opened.canvasThreadWords.attaching;
    const found = anchor.kind === "diagram" ? null : findObject(anchor.kind, anchor.id);
    const name = found?.state === "there" ? found.name : null;
    const problem = await opened.canvasThreads.movePin(threadId, anchor, pin);
    if (problem !== null) {
      const isObjectGone = problem.code === anchorNotFoundCode && anchor.kind !== "diagram";
      tell(isObjectGone ? objectGone(anchor.kind, name) : problem.reason, true);
      return false;
    }
    if (isTold) {
      tell(anchor.kind === "diagram" ? detached : attached(anchor.kind, name), false);
    }
    return true;
  }

  #withCanvas(use: (canvas: PlacesOnCanvas) => void): void {
    this.#ports.whenCanvasShown(() => {
      if (this.#canvas === null) {
        this.#waiting = use;
      } else {
        use(this.#canvas);
      }
    });
  }
}
