<!--
  The badge of a table, group or note with open discussions (DS-03.1): their number, and a dot when one
  of them has something unread. A click or Enter opens them; it selects nothing and starts no drag.
-->
<script lang="ts">
  import MessagesSquareIcon from "@lucide/svelte/icons/messages-square";

  import { discussionBadgeMessages } from "#lib/i18n/discussion-badge-messages.ts";

  import { badgeHeight, badgeText, type PlacedBadge } from "./badge-places.ts";
  import { badgeAttribute } from "./badge-tab-step.ts";

  let { badge, onOpen }: { badge: PlacedBadge; onOpen: () => void } = $props();

  const shownCount = $derived(badgeText(badge.openCount));
  const label = $derived(discussionBadgeMessages.label(badge.name, shownCount, badge.unreadCount));
</script>

<button
  type="button"
  {...{ [badgeAttribute]: badge.objectId }}
  data-canvas-control
  aria-label={label}
  title={label}
  class="nodrag nopan pointer-events-auto absolute z-20 flex cursor-pointer items-center justify-center gap-[3px] rounded-full border bg-card font-sans text-[10px] leading-none font-semibold text-foreground tabular-nums shadow-sm select-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none {badge.isDimmed
    ? 'opacity-25'
    : ''}"
  style="left: {badge.badgeX}px; top: {badge.badgeY}px; width: {badge.badgeWidth}px; height: {badgeHeight}px; transform: scale({badge.scale}); transform-origin: top left;"
  onpointerdown={(event) => event.stopPropagation()}
  ondblclick={(event) => event.stopPropagation()}
  onclick={(event) => {
    event.stopPropagation();
    onOpen();
  }}
>
  <MessagesSquareIcon aria-hidden="true" class="size-[11px] shrink-0 text-muted-foreground" />
  <span data-open-count>{shownCount}</span>
  {#if badge.unreadCount > 0}
    <span data-unread-dot class="size-1.5 shrink-0 rounded-full bg-blueprint"></span>
  {/if}
</button>
