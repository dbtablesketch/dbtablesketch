<script lang="ts">
  // Presentation mode's drawings on the canvas (feature 5), in diagram coordinates inside the
  // diagram layer, so they pan and zoom with the tables: pen and highlighter strokes, arrows,
  // boxes and the laser's fading trail. Pointer events pass through; the canvas draws.
  import DrawnStrokes from "./drawn-strokes.svelte";
  import LaserTrail from "./laser-trail.svelte";
  import type {
    DrawingColorName,
    DrawingStroke,
    LaserPoint,
    StrokeSize,
  } from "./presentation-drawing.svelte.ts";

  type Props = {
    strokes: DrawingStroke[];
    draftStroke: DrawingStroke | null;
    laserTrail: LaserPoint[];
    /** For the laser dot, which keeps its size on screen. */
    zoom: number;
    now: number;
    /** A text open for editing is drawn by its field instead. */
    editingStrokeId: string | null;
    /** The laser follows the chosen color and size. */
    laserColor: DrawingColorName;
    laserSize: StrokeSize;
  };

  let {
    strokes,
    draftStroke,
    laserTrail,
    zoom,
    now,
    editingStrokeId,
    laserColor,
    laserSize,
  }: Props = $props();

  const visibleStrokes = $derived(draftStroke ? [...strokes, draftStroke] : strokes);
</script>

<svg
  data-presentation-drawings
  class="pointer-events-none absolute top-0 left-0 z-40 overflow-visible"
  width="1"
  height="1"
  fill="none"
  aria-hidden="true"
>
  <DrawnStrokes strokes={visibleStrokes} {zoom} {editingStrokeId} />
  <LaserTrail {laserTrail} {zoom} {now} {laserColor} {laserSize} />
</svg>
