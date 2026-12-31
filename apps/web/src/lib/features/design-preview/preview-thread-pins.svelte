<!-- The pins on the preview's canvas (`?show=threads`), in diagram units. -->
<script lang="ts">
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";
  import type { ShownPin } from "#lib/features/canvas-threads/pin-places.ts";

  import { useEditorPreviewState } from "./editor-preview-state.svelte.ts";
  import type { PreviewCanvasView } from "./preview-canvas-view.ts";
  import type { PreviewCanvasThreads } from "./preview-canvas-threads.svelte.ts";

  let { canvas, threads }: { canvas: PreviewCanvasView; threads: PreviewCanvasThreads } = $props();

  const editor = useEditorPreviewState();

  const everyPin = $derived(editor.isPresenting ? [] : threads.pinsOn(canvas));
  const isOpen = (pin: ShownPin) =>
    pin.threads.some(({ threadId }) => threadId === threads.openThreadId);
  /** While they are hidden an open thread still shows its own (DS-13.5). */
  const pins = $derived(editor.areThreadsShown ? everyPin : everyPin.filter(isOpen));

  let answeredRequest: PreviewCanvasThreads["shownPinRequest"] = null;
  $effect(() => {
    const request = threads.shownPinRequest;
    if (request === null || request === answeredRequest) {
      return;
    }
    answeredRequest = request;
    const pin = everyPin.find((candidate) =>
      candidate.threads.some(({ threadId }) => threadId === request.threadId),
    );
    if (pin) {
      canvas.centerOn(pin.x, pin.y);
    }
  });
</script>

<ThreadPinsLayer
  {pins}
  view={canvas.viewRectangle}
  zoom={canvas.zoom}
  openThreadIds={threads.openThreadId === null ? [] : [threads.openThreadId]}
  connecting={threads.connectingOn(canvas)}
  describeObject={threads.describeObject}
  colorNumberOf={threads.colorNumberOf}
  onOpen={(pin) => threads.openPin(pin, canvas)}
/>
