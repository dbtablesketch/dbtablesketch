<script lang="ts">
  // The frame around the canvas while it stays with somebody else's view (RT-08.3), in their color, with
  // their name and Stop. The pointer goes through all of it but Stop. It says where they are while they
  // have no canvas in front of them (RT-08.4).
  import { personColor, personSurfaceStyle } from "./person-colors.ts";
  import { presenceMessages, type PlaceAwayFromCanvas } from "./presence-messages.ts";

  type Props = {
    name: string;
    colorNumber: number;
    /** Null while they are at the canvas. */
    whereTheyAre: PlaceAwayFromCanvas | null;
    onStop: () => void;
    /** The canvas has its toolbar at the top, so the name stands below it. */
    isBelowToolbar?: boolean;
  };

  let { name, colorNumber, whereTheyAre, onStop, isBelowToolbar = false }: Props = $props();
</script>

<div
  data-following-frame
  class="pointer-events-none absolute inset-0 z-30 border-3"
  style="border-color: {personColor(colorNumber)};"
>
  <div
    class="absolute left-1/2 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-md py-1 pr-1 pl-2.5 text-xs font-medium shadow-md {isBelowToolbar
      ? 'top-14'
      : 'top-2'}"
    style={personSurfaceStyle(colorNumber)}
  >
    <span role="status" class="min-w-0">
      <span class="block truncate">{presenceMessages.following(name)}</span>
      {#if whereTheyAre !== null}
        <span class="block font-normal">{presenceMessages.awayFromCanvas[whereTheyAre]}</span>
      {/if}
    </span>
    <button
      type="button"
      data-canvas-control
      class="pointer-events-auto shrink-0 rounded border border-current px-2 py-0.5 hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
      aria-label={presenceMessages.stopFollowing(name)}
      onclick={() => onStop()}
    >
      {presenceMessages.stop}
    </button>
  </div>
</div>
