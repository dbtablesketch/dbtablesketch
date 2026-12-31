<!--
  The pins of the canvas threads on the editor's canvas (DS-12.1), in diagram units: says where its objects
  are, moves the canvas to a pin that is asked for, zooms in where a click is on several (DS-13.4), and has
  the pins dragged (DS-13.3). Loaded once the diagram has a canvas thread (load-discussions-panel.ts). It stays
  while the pins are hidden (DS-13.5), since moving a pin by its menu asks it for places.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";

  import { DraggedPin } from "#lib/features/canvas-threads/dragged-pin.svelte.ts";
  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import { areaWherePinsPart } from "#lib/features/canvas-threads/gathered-pins.ts";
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

  const draggedPin = new DraggedPin({
    pinMoves: () => pinMoves,
    canvas: () => canvasView,
    pins: () => places.pins,
    boxOf: (anchor) => places.boxOf(anchor),
    pinAt,
    hasThread: (threadId) => discussions.pinnedThreads.some(({ id }) => id === threadId),
  });

  // When an object is deleted its pin stays where it was drawn last (DS-13.2).
  $effect(() => {
    for (const thread of discussions.pinnedThreads) {
      if (places.boxOf(thread.anchor) !== null) {
        pinMoves.seenSpots.note(thread, places.spotOf(thread));
      }
    }
  });

  onMount(() =>
    pinMoves.useCanvas({
      spotOfThread: (threadId) => places.spotOfThread(threadId),
      boxOfObject: (objectId) => places.boxes.get(objectId) ?? null,
      spotAt: (place) => draggedPin.spotAt(place),
      pinAt,
      viewCenter: () => viewport.viewCenter(),
    }),
  );

  onDestroy(() => draggedPin.cancel());

  const mayMove = $derived(discussions.level !== "view");
  $effect(() => {
    if (pinMoves.draggedThreadId !== null && (!mayMove || isOffline)) {
      const { notAllowed, offline } = canvasThreadMessages.words.attaching;
      draggedPin.cancel();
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
  pins={draggedPin.pins}
  view={canvasView.viewRectangle}
  zoom={canvasView.zoom}
  openThreadIds={openThread.threadIds}
  {describeObject}
  colorNumberOf={(person) => pinColorNumber(person?.id ?? null, colorsHere)}
  connecting={draggedPin.connecting}
  draggedThreadId={pinMoves.draggedThreadId}
  arePassedThrough={pinMoves.isConnecting}
  onPress={mayMove ? (threadId, press) => draggedPin.followPress(threadId, press) : undefined}
  onMenu={openMenu}
  onOpen={openPin}
/>
