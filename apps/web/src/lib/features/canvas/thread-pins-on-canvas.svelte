<!--
  The pins of the canvas threads on the editor's canvas (DS-12.1), in diagram units: says where its objects
  are. Loaded once the diagram has a canvas thread (load-discussions-panel.ts).
-->
<script lang="ts">
  import { pinColorNumber } from "#lib/features/canvas-threads/pin-colors.ts";
  import { placePins, type Box } from "#lib/features/canvas-threads/pin-places.ts";
  import ThreadPinsLayer from "#lib/features/canvas-threads/thread-pins-layer.svelte";
  import { threadsOnCanvas } from "#lib/features/canvas-threads/threads-on-canvas.ts";
  import {
    discussedObject,
    type DescribeObject,
    type FindObject,
  } from "#lib/features/discussions/discussion-object.ts";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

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

  const boxes = $derived(
    objectBoxes(index, canvasView.nodes, canvasView.detail, layout.columnDisplay),
  );
  const boxOf = (anchor: DiscussionAnchor): Box | null =>
    anchor.kind === "diagram" ? null : (boxes.get(anchor.id) ?? null);
  const findObject: FindObject = (kind, objectId) => discussions.findObject(kind, objectId);
  const pins = $derived(
    placePins(threadsOnCanvas(discussions.pinnedThreads, findObject, boxOf), boxOf),
  );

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

<!-- Part 4 of the canvas-threads plan opens the bubble with a pin's thread. -->
<ThreadPinsLayer
  {pins}
  view={canvasView.viewRectangle}
  zoom={canvasView.zoom}
  openThreadId={null}
  {describeObject}
  colorNumberOf={(person) => pinColorNumber(person?.id ?? null, colorsHere)}
  onOpen={() => {}}
/>
