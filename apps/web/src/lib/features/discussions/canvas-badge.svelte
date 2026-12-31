<!--
  A small button at an object on the canvas, for its open discussions (DS-03.1) or the assistant's findings
  about it (AI-04.2). A click or Enter opens them; it selects nothing and starts no drag.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  import { badgeHeight, type PlacedBadge } from "./badge-places.ts";
  import type { BadgeAttribute } from "./badge-tab-step.ts";

  type Props = {
    badge: PlacedBadge;
    attribute: BadgeAttribute;
    label: string;
    /** In pixels. */
    width: number;
    /** From the left of all that the object has, in pixels. */
    offset?: number;
    onOpen: () => void;
    children: Snippet;
  };

  let { badge, attribute, label, width, offset = 0, onOpen, children }: Props = $props();
</script>

<button
  type="button"
  {...{ [attribute]: badge.objectId }}
  data-canvas-badge
  data-canvas-control
  aria-label={label}
  title={label}
  class="nodrag nopan pointer-events-auto absolute z-20 flex cursor-pointer items-center justify-center gap-[3px] rounded-full border bg-card font-sans text-[10px] leading-none font-semibold text-foreground tabular-nums shadow-sm select-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none {badge.isDimmed
    ? 'opacity-25'
    : ''}"
  style="left: {badge.badgeX +
    offset *
      badge.scale}px; top: {badge.badgeY}px; width: {width}px; height: {badgeHeight}px; transform: scale({badge.scale}); transform-origin: top left;"
  onpointerdown={(event) => event.stopPropagation()}
  ondblclick={(event) => event.stopPropagation()}
  onclick={(event) => {
    event.stopPropagation();
    onOpen();
  }}
>
  {@render children()}
</button>
