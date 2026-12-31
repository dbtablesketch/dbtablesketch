<!-- The badge of a table with open findings of the assistant (AI-04.2): their number, with the assistant's
  mark. It stands beside that of the discussions, and opens the first card about the table. -->
<script lang="ts">
  import SparklesIcon from "@lucide/svelte/icons/sparkles";

  import { discussionBadgeMessages } from "#lib/i18n/discussion-badge-messages.ts";

  import { badgeText, badgeWidthOf, findingBadgeOffset, type PlacedBadge } from "./badge-places.ts";
  import { findingBadgeAttribute } from "./badge-tab-step.ts";
  import CanvasBadge from "./canvas-badge.svelte";

  let { badge, onOpen }: { badge: PlacedBadge; onOpen: () => void } = $props();

  const shownCount = $derived(badgeText(badge.findingCount));
</script>

<CanvasBadge
  {badge}
  attribute={findingBadgeAttribute}
  label={discussionBadgeMessages.findingsLabel(badge.name, shownCount)}
  width={badgeWidthOf(badge.findingCount, 0)}
  offset={findingBadgeOffset(badge)}
  {onOpen}
>
  <SparklesIcon aria-hidden="true" class="size-[11px] shrink-0 text-muted-foreground" />
  <span data-finding-count>{shownCount}</span>
</CanvasBadge>
