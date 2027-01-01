// A pin while it is dragged (DS-13.3), the same on both canvases: where the pointer has it, what it would be
// connected to there, and the pins as they are drawn meanwhile. What a drop stores is up to `PinMoves`.
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

import type { PinMoves } from "./move-pin.svelte.ts";
import { followPinPress, type PointerPlace } from "./pin-drag.ts";
import type { Box, NewPin, Place, ShownPin } from "./pin-places.ts";

/** A canvas on the screen, with what it shows in diagram units. */
export type CanvasOnScreen = { container: HTMLElement | null; viewRectangle: Box; zoom: number };

export type DraggedPinPorts = {
  pinMoves: () => Pick<PinMoves, "draggedThreadId" | "move">;
  canvas: () => CanvasOnScreen;
  /** The pins as they are without a drag. */
  pins: () => readonly ShownPin[];
  boxOf: (anchor: DiscussionAnchor) => Box | null;
  /** What a pin put there is connected to, and its place on that. */
  pinAt: (spot: Place) => NewPin;
  /** Whether the thread is still there, which somebody can delete during the drag. */
  hasThread: (threadId: string) => boolean;
};

export class DraggedPin {
  readonly #ports: DraggedPinPorts;
  #pointer = $state.raw<PointerPlace | null>(null);
  #cancelDrag = () => {};

  constructor(ports: DraggedPinPorts) {
    this.#ports = ports;
  }

  // Worked out anew when the canvas is zoomed under a pointer that lies still.
  readonly #spot = $derived.by(() => this.#pointer && this.#diagramSpot(this.#pointer));
  readonly #aim = $derived.by(() => this.#spot && this.#ports.pinAt(this.#spot));

  /** The dragged thread with the box that a drop would connect it to, null for none. */
  readonly connecting: { threadId: string; box: Box } | null = $derived.by(() => {
    const { draggedThreadId } = this.#ports.pinMoves();
    const box =
      this.#aim === null || !this.#isOnCanvas(this.#pointer)
        ? null
        : this.#ports.boxOf(this.#aim.anchor);
    return draggedThreadId === null || box === null ? null : { threadId: draggedThreadId, box };
  });

  /**
   * A dragged pin is free for as long, with its point at the pointer, and joins no other. It keeps its
   * place in the list, since an element that is moved in the page loses the pointer.
   */
  readonly pins: readonly ShownPin[] = $derived.by(() => {
    const pins = this.#ports.pins();
    const { draggedThreadId } = this.#ports.pinMoves();
    const spot = this.#spot;
    if (draggedThreadId === null || spot === null) {
      return pins;
    }
    return pins.flatMap((pin): ShownPin[] => {
      const dragged = pin.threads.find(({ threadId }) => threadId === draggedThreadId);
      if (dragged === undefined) {
        return [pin];
      }
      const [first, ...others] = pin.threads.filter((thread) => thread !== dragged);
      return [
        { ...spot, threads: [{ ...dragged, anchor: { kind: "diagram" }, pin: spot }] },
        ...(first === undefined ? [] : [{ ...pin, threads: [first, ...others] } as const]),
      ];
    });
  });

  /** The spot of the diagram there, null outside of the canvas. */
  spotAt(place: PointerPlace): Place | null {
    return this.#isOnCanvas(place) ? this.#diagramSpot(place) : null;
  }

  /** Follows a press on a pin, which can become a drag. */
  followPress(threadId: string, press: PointerEvent): void {
    const pinElement = press.currentTarget;
    this.#cancelDrag = followPinPress(press, {
      start: () => {
        this.#ports.pinMoves().draggedThreadId = threadId;
        if (pinElement instanceof Element && pinElement.isConnected) {
          // The pointer looks the same over everything then.
          pinElement.setPointerCapture(press.pointerId);
        }
      },
      moveTo: ({ clientX, clientY }) => (this.#pointer = { clientX, clientY }),
      drop: (place) => {
        const spot = this.spotAt(place);
        const isStillThere = this.#ports.hasThread(threadId);
        this.#end();
        if (spot !== null && isStillThere) {
          void this.#ports.pinMoves().move(threadId, this.#ports.pinAt(spot));
        }
      },
      cancel: () => this.#end(),
    });
  }

  /** Puts the pin back where it was. */
  cancel(): void {
    this.#cancelDrag();
  }

  #end(): void {
    this.#ports.pinMoves().draggedThreadId = null;
    this.#pointer = null;
  }

  #diagramSpot({ clientX, clientY }: PointerPlace): Place | null {
    const { container, viewRectangle, zoom } = this.#ports.canvas();
    const corner = container?.getBoundingClientRect();
    return corner === undefined
      ? null
      : {
          x: viewRectangle.x + (clientX - corner.left) / zoom,
          y: viewRectangle.y + (clientY - corner.top) / zoom,
        };
  }

  #isOnCanvas(place: PointerPlace | null): boolean {
    const edges = this.#ports.canvas().container?.getBoundingClientRect();
    return (
      place !== null &&
      edges !== undefined &&
      place.clientX >= edges.left &&
      place.clientX <= edges.right &&
      place.clientY >= edges.top &&
      place.clientY <= edges.bottom
    );
  }
}
