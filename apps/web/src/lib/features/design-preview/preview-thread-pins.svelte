<!-- The pins on the preview's canvas (`?show=threads`), in diagram units. -->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";

  import { DraggedPin } from "#lib/features/canvas-threads/dragged-pin.svelte.ts";
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewCanvasView } from "./preview-canvas-view.ts";
  import {
    boxOfObject,
    boxOnCanvas,
    type PreviewCanvasThreads,
  } from "./preview-canvas-threads.svelte.ts";

  let { canvas, threads }: { canvas: PreviewCanvasView; threads: PreviewCanvasThreads } = $props();

  const editor = useEditorPreviewState();

  const { pinMoves } = $derived(threads);
  const draggedPin = new DraggedPin({
    pinMoves: () => pinMoves,
    canvas: () => canvas,
    pins: () => (editor.isPresenting ? [] : threads.pinsOn(canvas)),
    boxOf: (anchor) => boxOnCanvas(canvas, anchor),
    pinAt: (spot) => threads.pinAt(spot, canvas),
    hasThread: (threadId) => threads.threads.some(({ id }) => id === threadId),
  });
  onDestroy(() => draggedPin.cancel());

  onMount(() =>
    pinMoves.useCanvas({
      spotOfThread: (threadId) => threads.spotOn(canvas, threadId),
      boxOfObject: (objectId) => boxOfObject(canvas, objectId),
      spotAt: (place) => draggedPin.spotAt(place),
      pinAt: (spot) => threads.pinAt(spot, canvas),
      viewCenter: () => {
        const { x, y, width, height } = canvas.viewRectangle;
        return { x: x + width / 2, y: y + height / 2 };
      },
    }),
  );

  $effect(() => threads.noteSpots(canvas));

  let answeredRequest: PreviewCanvasThreads["shownPinRequest"] = null;
  $effect(() => {
    const request = threads.shownPinRequest;
    if (request === null || request === answeredRequest) {
      return;
    }
    answeredRequest = request;
    const spot = threads.spotOn(canvas, request.threadId);
    if (spot !== null) {
      canvas.centerOn(spot.x, spot.y);
    }
  });
</script>

<ThreadPinsLayer
  pins={draggedPin.pins}
  view={canvas.viewRectangle}
  zoom={canvas.zoom}
  openThreadIds={threads.threadIdsBesidePin}
  connecting={draggedPin.connecting ?? threads.connectingOn(canvas)}
  draggedThreadId={pinMoves.draggedThreadId}
  arePassedThrough={pinMoves.isConnecting}
  describeObject={threads.describeObject}
  colorNumberOf={threads.colorNumberOf}
  onPress={threads.reader.level === "view"
    ? undefined
    : (threadId, press) => draggedPin.followPress(threadId, press)}
  onMenu={(pin) => threads.openMenu(pin, canvas)}
  onOpen={(pin) => threads.openPin(pin, canvas)}
/>
