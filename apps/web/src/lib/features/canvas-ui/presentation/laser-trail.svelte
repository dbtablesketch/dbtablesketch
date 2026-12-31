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

  /**
   * The glow around the dot: how strong it is at each part of its radius. It is the dot blurred by its
   * own radius, worked out once, since a blur would be made anew in every frame that the dot moves.
   */
  const glowStrengths: readonly (readonly [part: number, strength: number])[] = [
    [0, 0.393],
    [0.111, 0.37],
    [0.222, 0.307],
    [0.333, 0.225],
    [0.444, 0.145],
    [0.556, 0.082],
    [0.667, 0.04],
    [0.778, 0.017],
    [0.889, 0.007],
    [1, 0],
  ];
  /** The glow's radius, in radii of the dot. */
  const glowReach = 3.6;
  const glowId = $props.id();

  /** Steps that nobody sees, so that a line is not touched in every frame. */
  const opacitySteps = 20;

  function trailOpacity(time: number): number {
    const left = Math.min(1, Math.max(0, 1 - (now - time) / laserTrailLifetime));
    return Math.round(left * 0.8 * opacitySteps) / opacitySteps;
  }

  const color = $derived(drawingColorTokens[laserColor]);
  const dotRadius = $derived(laserDotRadius[laserSize] / zoom);
  const laserDot = $derived(laserTrail.at(-1));
</script>

<g stroke={color} stroke-width={laserTrailWidth[laserSize] / zoom} stroke-linecap="round">
  {#each laserTrail.slice(1) as trailPoint, index (trailPoint.time)}
    {@const previous = laserTrail[index]}
    {#if previous}
      <line
        x1={previous.x}
        y1={previous.y}
        x2={trailPoint.x}
        y2={trailPoint.y}
        style:opacity={trailOpacity(trailPoint.time)}
      />
    {/if}
  {/each}
</g>
{#if laserDot}
  <radialGradient id={glowId}>
    {#each glowStrengths as [part, strength] (part)}
      <stop offset={part} stop-color={color} stop-opacity={strength} />
    {/each}
  </radialGradient>
  <g style:transform="translate({laserDot.x}px, {laserDot.y}px)">
    <circle r={dotRadius * glowReach} fill="url(#{glowId})" />
    <circle data-laser-dot data-laser-color={laserColor} r={dotRadius} fill={color} />
  </g>
{/if}
