<!--
  The pins of the canvas threads on the editor's canvas (DS-12.1), in diagram units: says where its objects
  are, moves the canvas to a pin that is asked for, zooms in where a click is on several (DS-13.4), and has
  the pins dragged (DS-13.3). Loaded once the diagram has a canvas thread (load-discussions-panel.ts). It stays
  while the pins are hidden (DS-13.5), since moving a pin by its menu asks it for places.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";

  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import { areaWherePinsPart } from "#lib/features/canvas-threads/gathered-pins.ts";
  import { followPinPress, type PointerPlace } from "#lib/features/canvas-threads/pin-drag.ts";
  import {
    newPinAt,
    type NewPin,
    type Place,
    type ShownPin,
  } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";
  import {
    discussedObject,
    type DescribeObject,
    type FindObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { maximumZoom, useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { drawnPlacesOf } from "./drawn-places.svelte.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** The colors of the people who are here, by their id. */
    colorsHere: ReadonlyMap<string, number>;
    canvasView: CanvasLayerView;
    /** Whether the connection is lost, without which no pin can be moved. */
    isOffline?: boolean;
  };

  let { discussions, colorsHere, canvasView, isOffline = false }: Props = $props();

  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();

  const places = $derived(drawnPlacesOf(canvasView, discussions, { index, layout, selection }));
  const findObject: FindObject = (kind, objectId) => discussions.findObject(kind, objectId);
  const { pinMoves } = $derived(discussions);

  const pinAt = (spot: Place): NewPin => newPinAt(spot, places.connectable, places.noteBoxes);

  /** Where the pointer has the dragged pin, and what it would be connected to there. */
  let pointer = $state.raw<PointerPlace | null>(null);
  // Worked out anew when the canvas is zoomed under a pointer that lies still.
  const draggedSpot = $derived(pointer && diagramSpot(pointer));
  const aim = $derived(draggedSpot && pinAt(draggedSpot));
  const connecting = $derived.by(() => {
    const { draggedThreadId } = pinMoves;
    const box = aim === null || !isOnCanvas(pointer) ? null : places.boxOf(aim.anchor);
    return draggedThreadId === null || box === null ? null : { threadId: draggedThreadId, box };
  });

  /**
   * A dragged pin is free for as long, with its point at the pointer, and joins no other. It keeps its
   * place in the list, since an element that is moved in the page loses the pointer.
   */
  const pins = $derived.by((): readonly ShownPin[] => {
    const { draggedThreadId } = pinMoves;
    const spot = draggedSpot;
    if (draggedThreadId === null || spot === null) {
      return places.pins;
    }
    return places.pins.flatMap((pin): ShownPin[] => {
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

  // When an object is deleted its pin stays where it was drawn last (DS-13.2).
  $effect(() => {
    for (const thread of discussions.pinnedThreads) {
      if (places.boxOf(thread.anchor) !== null) {
        pinMoves.seenSpots.note(thread, places.spotOf(thread));
      }
    }
  });

  function diagramSpot({ clientX, clientY }: PointerPlace): Place | null {
    const corner = canvasView.container?.getBoundingClientRect();
    return corner === undefined
      ? null
      : {
          x: canvasView.viewRectangle.x + (clientX - corner.left) / canvasView.zoom,
          y: canvasView.viewRectangle.y + (clientY - corner.top) / canvasView.zoom,
        };
  }

  function isOnCanvas(place: PointerPlace | null): boolean {
    const edges = canvasView.container?.getBoundingClientRect();
    return (
      place !== null &&
      edges !== undefined &&
      place.clientX >= edges.left &&
      place.clientX <= edges.right &&
      place.clientY >= edges.top &&
      place.clientY <= edges.bottom
    );
  }

  onMount(() =>
    pinMoves.useCanvas({
      spotOfThread: (threadId) => places.spotOfThread(threadId),
      boxOfObject: (objectId) => places.boxes.get(objectId) ?? null,
      spotAt: (place) => (isOnCanvas(place) ? diagramSpot(place) : null),
      pinAt,
      viewCenter: () => viewport.viewCenter(),
    }),
  );

  let cancelDrag = () => {};
  onDestroy(() => cancelDrag());

  function endDrag() {
    pinMoves.draggedThreadId = null;
    pointer = null;
  }

  function followPress(threadId: string, press: PointerEvent) {
    const pinElement = press.currentTarget;
    cancelDrag = followPinPress(press, {
      start: () => {
        pinMoves.draggedThreadId = threadId;
        if (pinElement instanceof Element && pinElement.isConnected) {
          // The pointer looks the same over everything then.
          pinElement.setPointerCapture(press.pointerId);
        }
      },
      moveTo: ({ clientX, clientY }) => (pointer = { clientX, clientY }),
      drop: (place) => {
        const spot = isOnCanvas(place) ? diagramSpot(place) : null;
        const isStillThere = discussions.pinnedThreads.some(({ id }) => id === threadId);
        endDrag();
        if (spot !== null && isStillThere) {
          void pinMoves.move(threadId, pinAt(spot));
        }
      },
      cancel: endDrag,
    });
  }

  const mayMove = $derived(discussions.level !== "view");
  $effect(() => {
    if (pinMoves.draggedThreadId !== null && (!mayMove || isOffline)) {
      const { notAllowed, offline } = canvasThreadMessages.words.attaching;
      cancelDrag();
      // Why the access ended is said elsewhere.
      if (discussions.end === null) {
        discussions.pinMoves.tellProblem(mayMove ? offline : notAllowed);
      }
    }
  });

  const openThread = $derived(discussions.openCanvasThread);
  $effect(() => {
    const threadId = openThread.threadIdToShow;
    if (threadId === null || !discussions.isIndexLoaded) {
      return;
    }
    // Without a place, as on a group without tables, there is nothing to move to.
    const spot = places.spotOfThread(threadId);
    untrack(() => {
      openThread.threadIdToShow = null;
      if (spot !== null) {
        viewport.centerOn({ ...spot, w: 0, h: 0 });
      }
    });
  });

  const threadIdsOf = ({ threads }: ShownPin) => threads.map(({ threadId }) => threadId);

  /** Several threads part by zooming in, or are listed where no zoom parts them (DS-13.4). */
  function partPins({ threads }: ShownPin): boolean {
    const { viewRectangle, zoom } = canvasView;
    const canvasSize = { width: viewRectangle.width * zoom, height: viewRectangle.height * zoom };
    const spots = threads.map((thread) => places.spotOf(thread));
    const area = areaWherePinsPart(spots, canvasSize, maximumZoom);
    if (area !== null) {
      openThread.close();
      viewport.showArea({ x: area.x, y: area.y, w: area.width, h: area.height });
    }
    return area !== null;
  }

  function openPin(pin: ShownPin) {
    if (!partPins(pin)) {
      void openThread.openPin(threadIdsOf(pin));
    }
  }

  function openMenu(pin: ShownPin) {
    if (!partPins(pin)) {
      void openThread.openMenu(threadIdsOf(pin));
    }
  }

  /** The names that deleted objects had, which the server says with their threads. */
  const lastNames = $derived(
    new Map(
      discussions.pinnedThreads.map(({ anchor, lastAnchorName }) => [
        anchor.kind === "diagram" ? null : anchor.id,
        lastAnchorName,
      ]),
    ),
  );
  const describeObject: DescribeObject = (anchor) =>
    discussedObject(
      anchor,
      findObject,
      anchor.kind === "diagram" ? null : (lastNames.get(anchor.id) ?? null),
    );
</script>

<ThreadPinsLayer
  {pins}
  view={canvasView.viewRectangle}
  zoom={canvasView.zoom}
  openThreadIds={openThread.threadIds}
  {describeObject}
  colorNumberOf={(person) => pinColorNumber(person?.id ?? null, colorsHere)}
  {connecting}
  draggedThreadId={pinMoves.draggedThreadId}
  arePassedThrough={pinMoves.isConnecting}
  onPress={mayMove ? followPress : undefined}
  onMenu={openMenu}
  onOpen={openPin}
/>
