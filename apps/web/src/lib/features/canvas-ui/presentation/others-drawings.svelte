<script lang="ts">
  // What the others draw while presenting (RT-09.2), in diagram coordinates under one's own drawings:
  // the same strokes, arrows, boxes and texts in the colors chosen for them, and each laser with its
  // person's name. Nothing here takes the pointer, so nobody changes the drawings of others (RT-09.4).
  // It is played a little later than it was drawn, or jumps with reduced motion.
  import { prefersReducedMotion } from "svelte/motion";

  import { personSurfaceStyle } from "#lib/features/presence/person-colors.ts";

  import { glidingDrawings, jumpingDrawings } from "./drawing-glide.ts";
  import type { PersonDrawings } from "./drawing-sharing.ts";
  import DrawnStrokes from "./drawn-strokes.svelte";
  import LaserTrail from "./laser-trail.svelte";

  type Props = {
    drawings: readonly PersonDrawings[];
    zoom: number;
    /** The viewer's time, by which the lasers' trails fade and the strokes glide. */
    now: number;
  };

  let { drawings, zoom, now }: Props = $props();

  const shownDrawings = $derived(
    drawings.map((personDrawings) =>
      prefersReducedMotion.current
        ? jumpingDrawings(personDrawings, now)
        : glidingDrawings(personDrawings, now),
    ),
  );
</script>

{#each shownDrawings as { connectionId, person, strokes, draftStroke, laserTrail, laserColor, laserSize, playedUntil } (connectionId)}
  {@const laserDot = laserTrail.at(-1)}
  <svg
    data-others-drawings={person.userId}
    class="pointer-events-none absolute top-0 left-0 z-40 overflow-visible"
    width="1"
    height="1"
    fill="none"
    aria-hidden="true"
  >
    <DrawnStrokes strokes={draftStroke ? [...strokes, draftStroke] : strokes} {zoom} />
    <LaserTrail {laserTrail} {zoom} now={playedUntil} {laserColor} {laserSize} />
  </svg>
  {#if laserDot}
    <div
      data-other-laser={person.userId}
      aria-hidden="true"
      class="pointer-events-none absolute top-0 left-0 z-40 size-0 origin-top-left"
      style="transform: translate({laserDot.x}px, {laserDot.y}px) scale({1 / zoom});"
    >
      <span
        class="absolute top-3 left-3 max-w-40 truncate rounded px-1.5 py-0.5 text-[11px] leading-4 font-medium"
        style={personSurfaceStyle(person.colorNumber)}>{person.name}</span
      >
    </div>
  {/if}
{/each}
