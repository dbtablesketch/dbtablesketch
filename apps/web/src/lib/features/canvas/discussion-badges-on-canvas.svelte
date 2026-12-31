<!--
  The badges on the editor's canvas for discussions (DS-03) and the assistant's findings (AI-04.2): says where
  its objects are, finds their focus stops and opens the panel. Loaded once something has a badge (load-discussions-panel.ts).
-->
<script lang="ts">
  import type { Id } from "@dbtablesketch/core-protocol";

  import { boxOfPin } from "#lib/features/canvas-threads/pin-places.ts";
  import { peopleNamesBox } from "#lib/features/discussions/badge-places.ts";
  import DiscussionBadgesLayer from "#lib/features/discussions/discussion-badges-layer.svelte";
  import type { EditorDiscussions } from "#lib/features/discussions/editor-discussions.svelte.ts";
  import { useDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { useSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { useViewportState } from "#lib/state/viewport-state.svelte.ts";

  import { canvasTableStops, focusTable, tableNodeSelector } from "./canvas-keyboard.ts";
  import type { CanvasLayerView } from "./canvas-layer-view.ts";
  import { useCanvasState } from "./canvas-state.svelte.ts";
  import { areColumnNamesDrawn, discussedBoxesOf, objectObstacles } from "./discussed-boxes.ts";
  import { drawnPlacesOf } from "./drawn-places.svelte.ts";

  type Props = {
    discussions: EditorDiscussions;
    /** The tables the assistant found something about, with how many findings each has. */
    findingCounts?: ReadonlyMap<Id, number> | undefined;
    onOpenFindings: (tableId: Id) => void;
    canvasView: CanvasLayerView;
  };

  let { discussions, findingCounts = new Map(), onOpenFindings, canvasView }: Props = $props();

  const canvas = useCanvasState();
  const index = useDiagramIndex();
  const layout = useLayoutState();
  const selection = useSelectionState();
  const viewport = useViewportState();

  const areDrawn = $derived(areColumnNamesDrawn(canvasView.detail, layout.columnDisplay));
  const places = $derived(drawnPlacesOf(canvasView, discussions, { index, layout, selection }));
  const boxes = $derived(areDrawn ? places.boxes : new Map());
  const discussedBoxes = $derived(
    discussedBoxesOf(discussions.discussedObjects, findingCounts, index, boxes, {
      // A selected group or note has its tools there.
      hasToolsAbove: (kind, objectId) =>
        kind !== "table" && canvas.isSchemaEditable && selection.isSelected(objectId),
      isDimmed: (tableId) => canvas.isDimmed(tableId),
    }),
  );
  const objectsInTheWay = $derived(objectObstacles(index, boxes));
  const obstacles = $derived([
    ...objectsInTheWay,
    // A person chose where a pin is, and a badge has several places (D4).
    ...places.pins.map((pin) => ({
      objectId: `pin of ${pin.threads[0].threadId}`,
      ...boxOfPin(pin, canvasView.zoom),
    })),
    // Not the object's own box, since its badge leaves them room too.
    ...canvas.placedOtherSelections.map((placed) => ({
      objectId: `names at ${placed.objectId}`,
      ...peopleNamesBox(placed, canvasView.zoom),
    })),
  ]);

  const objectStops = `${tableNodeSelector}, [data-note-node], [data-group-header]`;
  const objectIdOfStop = ({ dataset }: HTMLElement) =>
    dataset.noteNode ?? dataset.groupHeader ?? dataset.id ?? null;

  function objectIdAt(element: Element): string | null {
    const stop = element.closest<HTMLElement>(objectStops);
    return stop === null ? null : objectIdOfStop(stop);
  }

  function stopOf(objectId: string): HTMLElement | null {
    const stops = canvasView.container?.querySelectorAll<HTMLElement>(objectStops) ?? [];
    return [...stops].find((stop) => objectIdOfStop(stop) === objectId) ?? null;
  }

  function goToTable(tableId: string) {
    if (canvasView.container) {
      void focusTable(tableId, {
        root: canvasView.container,
        tables: () => index.tables,
        viewRect: () => viewport.viewRect(),
        centerOn: (box) => viewport.centerOn(box),
      });
    }
  }
</script>

<DiscussionBadgesLayer
  {discussedBoxes}
  {obstacles}
  view={canvasView.viewRectangle}
  zoom={canvasView.zoom}
  tabStops={{ tables: canvasTableStops(() => index.tables), objectIdAt, stopOf }}
  onOpen={({ kind, objectId }) => discussions.showThreadsOf({ kind, id: objectId })}
  {onOpenFindings}
  onFocusTable={goToTable}
  onShowCorner={({ x, y, width }) => viewport.centerOn({ x: x + width, y, w: 0, h: 0 })}
/>
