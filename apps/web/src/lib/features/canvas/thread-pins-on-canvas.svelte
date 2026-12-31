<!--
  The pins of the canvas threads on the editor's canvas (DS-12.1), in diagram units: says where its objects
  are, moves the canvas to a pin that is asked for, and has the pins dragged (DS-13.3). Loaded once the diagram has a canvas thread (load-discussions-panel.ts).
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";

  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import { followPinPress, type PointerPlace } from "#lib/features/canvas-threads/pin-drag.ts";
  import {
    newPinAt,
    spotOfPin,
    type Box,
    type NewPin,
    type Place,
  } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";
  import { pinsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
  import {
    discussedObject,
    type DescribeObject,
    type FindObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import { canvasThreadMessages } from "#lib/i18n/canvas-thread-messages.ts";
  import type { DiscussionAnchor, PinnedThread } from "#lib/server-api/discussions-client.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { connectableObjects, objectBoxes } from "./discussed-boxes.ts";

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

  const boxes = $derived(
    objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay),
  );
  const boxOf = (anchor: DiscussionAnchor): Box | null =>
    anchor.kind === "diagram" ? null : (boxes.get(anchor.id) ?? null);
  const findObject: FindObject = (kind, objectId) => discussions.findObject(kind, objectId);
  const { pinMoves } = $derived(discussions);

  /** Where the pointer has the dragged pin, and what it would be connected to there. */
  let pointer = $state.raw<PointerPlace | null>(null);
  // Worked out anew when the canvas is zoomed under a pointer that lies still.
  const draggedSpot = $derived(pointer && diagramSpot(pointer));
  const aim = $derived(draggedSpot && pinAt(draggedSpot));
  const connecting = $derived.by(() => {
    const { draggedThreadId } = pinMoves;
    const box = aim === null || !isOnCanvas(pointer) ? null : boxOf(aim.anchor);
    return draggedThreadId === null || box === null ? null : { threadId: draggedThreadId, box };
  });

  /** A dragged pin is free for as long, with its point at the pointer. */
  function asDragged(thread: PinnedThread): PinnedThread {
    return thread.id === pinMoves.draggedThreadId && draggedSpot !== null
      ? { ...thread, anchor: { kind: "diagram" }, pin: draggedSpot }
      : thread;
  }
  const pins = $derived(
    pinsOnCanvas(discussions.pinnedThreads.map(asDragged), findObject, boxOf, pinMoves.seenSpots),
  );

  // When an object is deleted its pin stays where it was drawn last (DS-13.2).
  $effect(() => {
    for (const thread of discussions.pinnedThreads) {
      const { anchor, pin } = thread;
      const box = boxOf(anchor);
      if (anchor.kind !== "diagram" && box !== null) {
        pinMoves.seenSpots.note(thread, spotOfPin(pin, box));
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

  function pinAt(spot: Place): NewPin {
    const objects = connectableObjects(index, boxes, (id) => selection.isSelected(id));
    const noteBoxes = [...boxes].flatMap(([id, box]) =>
      index.get(id)?.kind === "note" ? [box] : [],
    );
    return newPinAt(spot, objects, noteBoxes);
  }

  onMount(() =>
    pinMoves.useCanvas({
      spotOfThread: (threadId) => {
        const pin = pins.find(({ threads }) => threads.some((one) => one.threadId === threadId));
        return pin === undefined ? null : { x: pin.x, y: pin.y };
      },
      boxOfObject: (objectId) => boxes.get(objectId) ?? null,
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
    const pin = pins.find(({ threads }) => threads.some((thread) => thread.threadId === threadId));
    untrack(() => {
      openThread.threadIdToShow = null;
      if (pin !== undefined) {
        viewport.centerOn({ x: pin.x, y: pin.y, w: 0, h: 0 });
      }
    });
  });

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
  openThreadId={openThread.threadIds[0] ?? null}
  {describeObject}
  colorNumberOf={(person) => pinColorNumber(person?.id ?? null, colorsHere)}
  {connecting}
  draggedThreadId={pinMoves.draggedThreadId}
  arePassedThrough={pinMoves.isConnecting}
  onPress={mayMove ? followPress : undefined}
  onMenu={({ threads }) => void openThread.openMenu(threads.map(({ threadId }) => threadId))}
  onOpen={({ threads }) => void openThread.openPin(threads.map(({ threadId }) => threadId))}
/>
