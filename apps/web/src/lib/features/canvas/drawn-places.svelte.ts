// Where the editor's canvas has its objects and its pins now, in diagram units. The badges, the pins, the
// bubble and a new thread all ask for it, so it is worked out once for each canvas, and only what one of
// them reads. Loaded with the first of them.
import type { Id } from "@dbtablesketch/core-protocol";

import { gatherPins } from "#lib/features/canvas-threads/gathered-pins.ts";
import {
  placePins,
  spotOfPin,
  type Box,
  type CanvasThread,
  type ConnectableObject,
  type Place,
  type ShownPin,
} from "#lib/features/canvas-threads/pin-places.ts";
import { threadsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import type { CanvasLayerView } from "./canvas-layer-view.ts";
import { connectableObjects, objectBoxes, type ObjectBoxes } from "./discussed-boxes.ts";

export type DrawnPlacesPorts = {
  canvasView: Pick<CanvasLayerView, "nodes" | "detail" | "zoom">;
  discussions: Pick<
    EditorDiscussions,
    "pinnedThreads" | "openedThreadIds" | "findObject" | "pinMoves"
  >;
  index: Pick<DiagramIndex, "entries" | "tablesOf" | "groupRegionOf">;
  layout: Pick<LayoutState, "columnDisplay" | "areThreadsShown">;
  selection: Pick<SelectionState, "isSelected">;
};

export class DrawnPlaces {
  readonly #ports: DrawnPlacesPorts;

  constructor(ports: DrawnPlacesPorts) {
    this.#ports = ports;
  }

  /** The box of every object, but of a group without tables. */
  readonly boxes: ObjectBoxes = $derived.by(() => {
    const { canvasView, index, layout } = this.#ports;
    return objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay);
  });

  /** What a pin can be on, those drawn on top last. */
  readonly connectable: readonly ConnectableObject[] = $derived.by(() =>
    connectableObjects(this.#ports.index, this.boxes, (id) => this.#ports.selection.isSelected(id)),
  );

  readonly noteBoxes: readonly Box[] = $derived.by(() =>
    [...this.boxes].flatMap(([id, box]) =>
      this.#ports.index.entries.get(id)?.kind === "note" ? [box] : [],
    ),
  );

  /** The canvas threads that have a spot now, whether their pins are shown or hidden. */
  readonly threads: readonly CanvasThread[] = $derived.by(() => {
    const { discussions } = this.#ports;
    return threadsOnCanvas(
      discussions.pinnedThreads,
      (kind, objectId) => discussions.findObject(kind, objectId),
      this.boxOf,
      discussions.pinMoves.seenSpots,
    );
  });

  /** While the pins are hidden an opened thread still shows its own (DS-13.5). */
  readonly #shownThreads: readonly CanvasThread[] = $derived.by(() => {
    const { discussions, layout } = this.#ports;
    return layout.areThreadsShown
      ? this.threads
      : this.threads.filter(({ threadId }) => discussions.openedThreadIds.includes(threadId));
  });

  readonly #pinsAtSpots: readonly ShownPin[] = $derived.by(() =>
    placePins(this.#shownThreads, this.boxOf),
  );

  /** The pins that are drawn at this zoom, in view or not (DS-13.4). */
  readonly pins: readonly ShownPin[] = $derived.by(() =>
    gatherPins(this.#pinsAtSpots, this.#ports.canvasView.zoom),
  );

  readonly boxOf = (anchor: DiscussionAnchor): Box | null =>
    anchor.kind === "diagram" ? null : (this.boxes.get(anchor.id) ?? null);

  spotOf({ pin, anchor }: Pick<CanvasThread, "pin" | "anchor">): Place {
    return spotOfPin(pin, this.boxOf(anchor));
  }

  /** The thread's own spot, also where its pin is gathered with others or hidden. */
  spotOfThread(threadId: Id): Place | null {
    const thread = this.threads.find((one) => one.threadId === threadId);
    return thread === undefined ? null : this.spotOf(thread);
  }
}

type KnownPlaces = { discussions: EditorDiscussions; places: DrawnPlaces };
const placesByCanvas = new WeakMap<CanvasLayerView, KnownPlaces>();

/** The places of a canvas, the same for all who ask. */
export function drawnPlacesOf(
  canvasView: CanvasLayerView,
  discussions: EditorDiscussions,
  states: Pick<DrawnPlacesPorts, "index" | "layout" | "selection">,
): DrawnPlaces {
  const known = placesByCanvas.get(canvasView);
  if (known?.discussions === discussions) {
    return known.places;
  }
  let places!: DrawnPlaces;
  // They outlive whichever component asked first.
  $effect.root(() => {
    places = new DrawnPlaces({ canvasView, discussions, ...states });
  });
  placesByCanvas.set(canvasView, { discussions, places });
  return places;
}
