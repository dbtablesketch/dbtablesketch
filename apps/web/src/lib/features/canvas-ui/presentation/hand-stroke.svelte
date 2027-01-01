<svelte:options namespace="svg" />

<script lang="ts">
  // A stroke of the pen or the highlighter. A long one is drawn in pieces, of which only the last changes
  // while it grows, so a frame costs the same however long it is (RT-09.11).
  import type { DrawingStroke } from "./presentation-drawing.svelte.ts";
  import { type StrokePiece, strokePieces } from "./stroke-pieces.ts";

  type Props = { stroke: DrawingStroke; color: string };

  let { stroke, color }: Props = $props();

  /** Not reactive: only what the next pieces are compared with. */
  const known: { pieces: readonly StrokePiece[] } = { pieces: [] };
  const pieces = $derived.by(() => {
    known.pieces = strokePieces(stroke.points, known.pieces);
    return known.pieces;
  });

  const look = $derived({
    "data-drawing": stroke.tool,
    stroke: color,
    "stroke-width": stroke.width,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    opacity: stroke.tool === "highlighter" ? 0.35 : 1,
  } as const);
</script>

{#if pieces.length > 1}
  <!-- See-through as a whole, so the highlighter is not darker where two pieces meet. -->
  <g {...look}>
    {#each pieces as { path }, index (index)}
      <path d={path} />
    {/each}
  </g>
{:else}
  <path {...look} d={pieces[0]?.path ?? ""} />
{/if}
