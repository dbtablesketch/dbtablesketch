<script lang="ts">
  // What the others have selected (RT-02.3): an outline in each person's color with their name, one
  // outline inside the other when several selected the same object. Drawn in diagram units inside
  // the zoomed layer of either canvas and never in the way of a click. The canvas renders it twice:
  // `back` below the lines, so a line stays as it is on top of its outline, and `front` over the
  // tables.
  import { personColor, personSurfaceStyle } from "./person-colors.ts";
  import type { PlacedSelection } from "./selected-place.ts";

  type Props = {
    selections: readonly PlacedSelection[];
    layer: "back" | "front";
    zoom: number;
  };

  let { selections, layer, zoom }: Props = $props();

  /** The outlines and names one object gets; "+n" stands for the others. */
  const shownPersonCount = 3;
  /** Room for the marks of one's own selection, in diagram units. */
  const outlineDistance = 5;
  const tableCornerRadius = 8;
  /** In screen pixels: an outline, and from one outline to the next. */
  const outlineWidth = 2;
  const outlineStep = 4;
  /** The widest a line is drawn, in diagram units. */
  const lineWidth = 2;

  /** Around a box each outline lies outside the one before; in a row, inside it. */
  function boxStyle(place: PlacedSelection["place"] & { kind: "box" | "row" }, index: number) {
    const step = (index * outlineStep) / zoom;
    const distance = place.kind === "box" ? outlineDistance + step : -step;
    const radius = place.kind === "box" ? tableCornerRadius + distance : 2;
    return (
      `left: ${place.x - distance}px; top: ${place.y - distance}px; ` +
      `width: ${Math.max(0, place.width + distance * 2)}px; ` +
      `height: ${Math.max(0, place.height + distance * 2)}px; ` +
      `border-width: ${outlineWidth / zoom}px; border-radius: ${radius}px;`
    );
  }

  function lineOutlineWidth(index: number): number {
    return lineWidth + ((outlineWidth + index * outlineStep) * 2) / zoom;
  }

  /** Above a box and a line's middle, and to the right of a row, which has rows above it. */
  function namesStyle(place: PlacedSelection["place"], shownCount: number): string {
    const scale = `scale(${1 / zoom})`;
    if (place.kind === "line") {
      return `left: ${place.middle.x}px; top: ${place.middle.y}px; transform: ${scale} translate(-50%, calc(-100% - 12px)); transform-origin: top left;`;
    }
    if (place.kind === "row") {
      return `left: ${place.x + place.width}px; top: ${place.y + place.height / 2}px; transform: ${scale} translate(10px, -50%); transform-origin: top left;`;
    }
    const outlines = outlineDistance + ((shownCount - 1) * outlineStep) / zoom;
    return `left: ${place.x - outlines}px; top: ${place.y - outlines}px; transform: ${scale} translate(0, calc(-100% - 2px)); transform-origin: top left;`;
  }
</script>

{#if layer === "back"}
  <svg
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 overflow-visible"
    width="1"
    height="1"
    fill="none"
  >
    {#each selections as { objectId, people, place } (objectId)}
      {#if place.kind === "line"}
        <!-- The widest first, so each narrower one lies on it. -->
        {#each people.slice(0, shownPersonCount).reverse() as person, index (person.userId)}
          <path
            data-other-selection={objectId}
            data-person={person.userId}
            d={place.path}
            stroke={personColor(person.colorNumber)}
            stroke-width={lineOutlineWidth(Math.min(people.length, shownPersonCount) - 1 - index)}
            stroke-linejoin="round"
          />
        {/each}
      {/if}
    {/each}
  </svg>
{:else}
  {#each selections as { objectId, people, place } (objectId)}
    {@const shownPeople = people.slice(0, shownPersonCount)}
    {#if place.kind !== "line"}
      {#each shownPeople as person, index (person.userId)}
        <div
          data-other-selection={objectId}
          data-person={person.userId}
          aria-hidden="true"
          class="pointer-events-none absolute z-10"
          style="{boxStyle(place, index)} border-color: {personColor(person.colorNumber)};"
        ></div>
      {/each}
    {/if}
    <div
      data-other-selection-names={objectId}
      aria-hidden="true"
      class="pointer-events-none absolute z-10 flex w-max gap-0.5 text-[11px] leading-4 font-medium"
      style={namesStyle(place, shownPeople.length)}
    >
      {#each shownPeople as person (person.userId)}
        <span
          class="max-w-32 truncate rounded px-1.5"
          style={personSurfaceStyle(person.colorNumber)}>{person.name}</span
        >
      {/each}
      {#if people.length > shownPersonCount}
        <span class="rounded border bg-card px-1 text-foreground"
          >+{people.length - shownPersonCount}</span
        >
      {/if}
    </div>
  {/each}
{/if}
