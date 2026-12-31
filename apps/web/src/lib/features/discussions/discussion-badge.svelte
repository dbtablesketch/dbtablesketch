<!--
  The badge of a table, group or note with open discussions (DS-03.1): their number, and a dot when one
  of them has something unread.
-->
<script lang="ts">
  import MessagesSquareIcon from "@lucide/svelte/icons/messages-square";

  import { discussionBadgeMessages } from "#lib/i18n/discussion-badge-messages.ts";

  import { badgeText, badgeWidthOf, type PlacedBadge } from "./badge-places.ts";
  import { badgeAttribute } from "./badge-tab-step.ts";
  import CanvasBadge from "./canvas-badge.svelte";

  let { badge, onOpen }: { badge: PlacedBadge; onOpen: () => void } = $props();

  const shownCount = $derived(badgeText(badge.openCount));
  const label = $derived(discussionBadgeMessages.label(badge.name, shownCount, badge.unreadCount));
</script>

<CanvasBadge
  {badge}
  attribute={badgeAttribute}
  {label}
  width={badgeWidthOf(badge.openCount, badge.unreadCount)}
  {onOpen}
>
  <MessagesSquareIcon aria-hidden="true" class="size-[11px] shrink-0 text-muted-foreground" />
  <span data-open-count>{shownCount}</span>
  {#if badge.unreadCount > 0}
    <span data-unread-dot class="size-1.5 shrink-0 rounded-full bg-blueprint"></span>
  {/if}
</CanvasBadge>
