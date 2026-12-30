<svelte:options namespace="svg" />

<script lang="ts">
  // Drawings of presentation mode in diagram coordinates, one's own and those of others alike: pen and
  // highlighter strokes, arrows, boxes and texts. Drawn inside the svg of the layer they are in.
  import {
    drawingColorTokens,
    type DrawingStroke,
    type Point,
    textLineHeight,
  } from "./presentation-drawing.svelte.ts";

  type Props = {
    strokes: readonly DrawingStroke[];
    zoom: number;
    /** A text open for editing is drawn by its field instead. */
    editingStrokeId?: string | null;
  };

  let { strokes, zoom, editingStrokeId = null }: Props = $props();

  function polyline(points: Point[]): string {
    const [first, ...rest] = points;
    if (!first) {
      return "";
    }
    // A single click draws a dot: a zero-length segment with a round cap.
    const tail = rest.length > 0 ? rest : [first];
    return `M${first.x} ${first.y} ${tail.map((point) => `L${point.x} ${point.y}`).join(" ")}`;
  }

  /** The two sides of an arrowhead at the end of a straight arrow. */
  function arrowHead(stroke: DrawingStroke): string {
    const [start, end] = stroke.points;
    if (!start || !end) {
      return "";
    }
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLength = stroke.width * 3 + 8 / zoom;
    const side = (offset: number) => ({
      x: end.x - headLength * Math.cos(angle + offset),
      y: end.y - headLength * Math.sin(angle + offset),
    });
    const left = side(Math.PI / 7);
    const right = side(-Math.PI / 7);
    return `M${left.x} ${left.y} L${end.x} ${end.y} L${right.x} ${right.y}`;
  }
</script>

{#each strokes as stroke (stroke.id)}
  {@const color = drawingColorTokens[stroke.color]}
  {#if stroke.tool === "text"}
    {#if stroke.id !== editingStrokeId}
      {@const [anchor] = stroke.points}
      <text
        data-drawing="text"
        x={anchor?.x ?? 0}
        y={anchor?.y ?? 0}
        fill={color}
        font-size={stroke.width}
        font-weight="600"
        dominant-baseline="hanging"
        class="font-sans"
      >
        {#each (stroke.text ?? "").split("\n") as line, lineIndex (lineIndex)}
          <tspan x={anchor?.x ?? 0} dy={lineIndex === 0 ? 0 : stroke.width * textLineHeight}
            >{line || " "}</tspan
          >
        {/each}
      </text>
    {/if}
  {:else if stroke.tool === "box"}
    {@const [start, end] = stroke.points}
    {#if start && end}
      <rect
        data-drawing={stroke.tool}
        x={Math.min(start.x, end.x)}
        y={Math.min(start.y, end.y)}
        width={Math.abs(end.x - start.x)}
        height={Math.abs(end.y - start.y)}
        rx={4 / zoom}
        stroke={color}
        stroke-width={stroke.width}
      />
    {/if}
  {:else if stroke.tool === "arrow"}
    <g data-drawing={stroke.tool} stroke={color} stroke-width={stroke.width}>
      <path d={polyline(stroke.points)} stroke-linecap="round" />
      <path d={arrowHead(stroke)} stroke-linecap="round" stroke-linejoin="round" />
    </g>
  {:else}
    <path
      data-drawing={stroke.tool}
      d={polyline(stroke.points)}
      stroke={color}
      stroke-width={stroke.width}
      stroke-linecap="round"
      stroke-linejoin="round"
      opacity={stroke.tool === "highlighter" ? 0.35 : 1}
    />
  {/if}
{/each}
