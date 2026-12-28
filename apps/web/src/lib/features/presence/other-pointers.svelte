<script lang="ts">
  // The pointers of the others on the canvas, each with its name (RT-02.2). Drawn in diagram units
  // inside the zoomed layer of either canvas, of the same size at any zoom. A move changes only the
  // `transform` of one element, which glides there, or jumps with reduced motion (RT-02.9).
  import { personColor, personSurfaceStyle } from "./person-colors.ts";
  import type { OtherPointer } from "./present-people-list.ts";

  let { pointers, zoom }: { pointers: readonly OtherPointer[]; zoom: number } = $props();
</script>

{#each pointers as { connectionId, person, x, y } (connectionId)}
  <div
    data-other-pointer={person.userId}
    aria-hidden="true"
    class="pointer-events-none absolute top-0 left-0 z-40 size-0 transition-transform duration-80 ease-linear motion-reduce:transition-none"
    style="transform: translate({x}px, {y}px);"
  >
    <!-- Scaled apart from the place, so a zoom does not glide. -->
    <div class="absolute top-0 left-0 origin-top-left" style="transform: scale({1 / zoom});">
      <svg width="16" height="18" viewBox="0 0 16 18" class="block overflow-visible">
        <path
          d="M0 0 L0 14 L4 10.5 L6.5 16 L9 15 L6.5 9.5 L12 9.5 Z"
          fill={personColor(person.colorNumber)}
          stroke="var(--card)"
          stroke-width="1.5"
          stroke-linejoin="round"
          paint-order="stroke"
        />
      </svg>
      <span
        class="absolute top-4 left-2.5 max-w-40 truncate rounded px-1.5 py-0.5 text-[11px] leading-4 font-medium"
        style={personSurfaceStyle(person.colorNumber)}>{person.name}</span
      >
    </div>
  </div>
{/each}
