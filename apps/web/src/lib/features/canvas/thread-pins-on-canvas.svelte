<!--
  The pins of the canvas threads on the editor's canvas (DS-12.1), in diagram units: says where its objects
  are, and moves the canvas to a pin that is asked for. Loaded once the diagram has a canvas thread (load-discussions-panel.ts).
-->
<script lang="ts">
  import { untrack } from "svelte";

  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import type { Box } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";
  import { pinsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
  import {
    discussedObject,
    type DescribeObject,
    type FindObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { objectBoxes } from "./discussed-boxes.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** The colors of the people who are here, by their id. */
    colorsHere: ReadonlyMap<string, number>;
    canvasView: CanvasLayerView;
  };

  let { discussions, colorsHere, canvasView }: Props = $props();

  const index = useDiagramIndex();
  const layout = useLayoutState();
  const viewport = useViewportState();

  const boxes = $derived(
    objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay),
  );
  const boxOf = (anchor: DiscussionAnchor): Box | null =>
    anchor.kind === "diagram" ? null : (boxes.get(anchor.id) ?? null);
  const findObject: FindObject = (kind, objectId) => discussions.findObject(kind, objectId);
  const pins = $derived(pinsOnCanvas(discussions.pinnedThreads, findObject, boxOf));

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
  onOpen={({ threads }) => void openThread.openPin(threads.map(({ threadId }) => threadId))}
/>
