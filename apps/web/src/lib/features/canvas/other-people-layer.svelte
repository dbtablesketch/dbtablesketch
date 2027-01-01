<script lang="ts">
  // The others on the canvas (RT-02.2, RT-02.3): their pointers and what they have selected, in Svelte
  // Flow's zoomed layer, what they draw while both present (RT-09.2), and this person's pointer for them.
  // Loaded on a server only (load-other-people-layer.ts). The selections get their places again when they,
  // or what is drawn, changes, and never for a pointer that moves.
  import type { IndexEntry } from "@dbtablesketch/core-protocol";
  import { ViewportPortal, type Viewport } from "@xyflow/svelte";

  import OthersDrawings from "#lib/features/canvas-ui/presentation/others-drawings.svelte";
  import type { DiagramPresence } from "#lib/features/presence/diagram-presence.svelte.ts";
  import OtherPointers from "#lib/features/presence/other-pointers.svelte";
  import OtherSelections from "#lib/features/presence/other-selections.svelte";
  import type { ScreenPoint } from "#lib/features/presence/presence-sender.ts";

  import { useLayoutState } from "#lib/state/layout-state.svelte.ts";

  import { useCanvasState } from "./canvas-state.svelte.ts";
  import type { CanvasNode, PlainLine, RelationshipEdge } from "./flow-elements.ts";
  import { placeOtherSelections } from "./other-selection-places.ts";

  type Props = {
    presence: DiagramPresence;
    /** The canvas, whose pointer the others see. */
    container: HTMLElement;
    view: Viewport;
    nodes: readonly CanvasNode[];
    edges: readonly RelationshipEdge[];
    plainLines: readonly PlainLine[];
    areCommentsShown: boolean;
    /** The tables near the view while they are rectangles; asked only when somebody selected some. */
    readRectangleTables: () => readonly IndexEntry[];
  };

  let {
    presence,
    container,
    view,
    nodes,
    edges,
    plainLines,
    areCommentsShown,
    readRectangleTables,
  }: Props = $props();

  const canvas = useCanvasState();
  const layout = useLayoutState();
  const othersDrawings = $derived(layout.isPresenting ? presence.drawings.others.drawings : []);
  /** Not reactive to what they draw, only to who does. */
  const drawingConnections = $derived(
    othersDrawings.map(({ connectionId }) => connectionId).join(" "),
  );
  /**
   * View > Show other cursors leaves the outlines there. Whose drawings show has no pointer besides:
   * their pen or laser is where they are.
   */
  const shownPointers = $derived.by(() => {
    if (!layout.areOtherCursorsShown) {
      return [];
    }
    const hiddenConnections = drawingConnections.split(" ");
    return presence.others.pointers.filter(
      ({ connectionId }) => !hiddenConnections.includes(connectionId),
    );
  });

  const placedSelections = $derived(
    presence.others.selections.length === 0
      ? []
      : placeOtherSelections(presence.others.selections, {
          nodes,
          edges,
          plainLines,
          areCommentsShown,
          rectangleTables: readRectangleTables(),
          liveBend: canvas.liveBend,
          liveRoute: canvas.liveRoute,
        }),
  );

  $effect(() => {
    canvas.placedOtherSelections = placedSelections;
    return () => (canvas.placedOtherSelections = []);
  });

  /** Null beside the canvas, where a drag that began on it may have taken the pointer. */
  function pointOnCanvas({ clientX, clientY }: ScreenPoint) {
    const { left, top, right, bottom } = container.getBoundingClientRect();
    if (clientX < left || clientX > right || clientY < top || clientY > bottom) {
      return null;
    }
    return { x: (clientX - left - view.x) / view.zoom, y: (clientY - top - view.y) / view.zoom };
  }

  $effect(() => presence.attachCanvas(pointOnCanvas));

  $effect(() => {
    const followedCanvas = container;
    const follow = ({ clientX, clientY }: PointerEvent) =>
      presence.movePointer({ clientX, clientY });
    // A dialog or a panel over the canvas takes the pointer away too.
    const leave = () => presence.movePointer(null);
    followedCanvas.addEventListener("pointermove", follow, { capture: true, passive: true });
    followedCanvas.addEventListener("pointerleave", leave);
    followedCanvas.addEventListener("pointercancel", leave);
    return () => {
      followedCanvas.removeEventListener("pointermove", follow, { capture: true });
      followedCanvas.removeEventListener("pointerleave", leave);
      followedCanvas.removeEventListener("pointercancel", leave);
    };
  });
</script>

{#if placedSelections.length > 0}
  <!-- Under the plain lines, which are in the same layer (PF-01.4). -->
  <ViewportPortal
    target="back"
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 {plainLines.length > 0 ? '-z-1' : ''}"
  >
    <OtherSelections selections={placedSelections} layer="back" zoom={view.zoom} />
  </ViewportPortal>
{/if}
{#if placedSelections.length > 0 || shownPointers.length > 0}
  <!-- Above every table, also the selected ones that Svelte Flow lifts to z-index 1000. -->
  <ViewportPortal
    target="front"
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 z-2000"
  >
    <OtherSelections selections={placedSelections} layer="front" zoom={view.zoom} />
    <OtherPointers pointers={shownPointers} zoom={view.zoom} />
  </ViewportPortal>
{/if}
{#if othersDrawings.length > 0}
  <!-- Under one's own drawings, whichever of the two came first. -->
  <ViewportPortal
    target="front"
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 z-1999"
  >
    <OthersDrawings drawings={othersDrawings} zoom={view.zoom} now={presence.drawings.others.now} />
  </ViewportPortal>
{/if}
