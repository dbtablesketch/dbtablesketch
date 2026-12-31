<svelte:options namespace="svg" />

<script lang="ts">
  // The laser's dot with its fading trail, one's own and those of others alike. Drawn inside the svg of
  // the layer it is in, of the same size on screen at any zoom.
  import {
    type DrawingColorName,
    drawingColorTokens,
    laserTrailLifetime,
    type LaserPoint,
    type StrokeSize,
  } from "./presentation-drawing.svelte.ts";

  type Props = {
    laserTrail: readonly LaserPoint[];
    zoom: number;
    /** The time the trail fades by, on the clock of its points. */
    now: number;
    laserColor: DrawingColorName;
    laserSize: StrokeSize;
  };

  let { laserTrail, zoom, now, laserColor, laserSize }: Props = $props();

  /** The laser dot's radius and its trail's width on screen, in pixels, by size. */
  const laserDotRadius: Record<StrokeSize, number> = { thin: 4, medium: 6, thick: 10 };
  const laserTrailWidth: Record<StrokeSize, number> = { thin: 2, medium: 4, thick: 8 };

  const laserDot = $derived(laserTrail.at(-1));
</script>

{#each laserTrail.slice(1) as trailPoint, index (trailPoint.time)}
  {@const previous = laserTrail[index]}
  {#if previous}
    <line
      x1={previous.x}
      y1={previous.y}
      x2={trailPoint.x}
      y2={trailPoint.y}
      stroke={drawingColorTokens[laserColor]}
      stroke-width={laserTrailWidth[laserSize] / zoom}
      stroke-linecap="round"
      opacity={Math.min(1, Math.max(0, 1 - (now - trailPoint.time) / laserTrailLifetime)) * 0.8}
    />
  {/if}
{/each}
{#if laserDot}
  <circle
    data-laser-dot
    data-laser-color={laserColor}
    cx={laserDot.x}
    cy={laserDot.y}
    r={laserDotRadius[laserSize] / zoom}
    fill={drawingColorTokens[laserColor]}
    style="filter: drop-shadow(0 0 {laserDotRadius[laserSize] / zoom}px {drawingColorTokens[
      laserColor
    ]});"
  />
{/if}
