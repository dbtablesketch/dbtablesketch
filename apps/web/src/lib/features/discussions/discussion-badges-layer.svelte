<!--
  The discussion badges over the canvas (DS-03), those in view, drawn in diagram units inside the zoomed
  layer of either canvas. The canvas says where its objects are; a change of a number draws this layer
  again and no table.
-->
<script lang="ts">
  import { waitForElement } from "#lib/features/canvas-ui/canvas-table-keys.ts";

  import {
    placeBadges,
    type BadgeBox,
    type BadgeObstacle,
    type DiscussedBox,
  } from "./badge-places.ts";
  import { badgeAttribute, badgeTabStep, type BadgeTabStops } from "./badge-tab-step.ts";
  import DiscussionBadge from "./discussion-badge.svelte";

  type Props = {
    /** The objects that have a badge at this level of detail, in view or not. */
    discussedBoxes: readonly DiscussedBox[];
    obstacles: readonly BadgeObstacle[];
    /** What the canvas shows, in diagram units. */
    view: BadgeBox;
    zoom: number;
    tabStops: Omit<BadgeTabStops, "hasBadge">;
    onOpen: (discussedBox: DiscussedBox) => void;
    onFocusTable: (tableId: string) => void;
    /** Moves the canvas until the object's top right corner is well in view. */
    onShowCorner: (discussedBox: DiscussedBox) => void;
  };

  let {
    discussedBoxes,
    obstacles,
    view,
    zoom,
    tabStops,
    onOpen,
    onFocusTable,
    onShowCorner,
  }: Props = $props();

  const placedBadges = $derived(placeBadges(discussedBoxes, obstacles, view, zoom));

  /** As long as the canvas may take to move there. */
  const longestWaitMilliseconds = 1000;

  const findBadge = (objectId: string) =>
    document.querySelector<HTMLElement>(`[${badgeAttribute}="${CSS.escape(objectId)}"]`);

  async function focusBadge(objectId: string) {
    const badge = findBadge(objectId);
    if (badge) {
      badge.focus();
      return;
    }
    const discussedBox = discussedBoxes.find((box) => box.objectId === objectId);
    if (discussedBox) {
      const focusedBefore = document.activeElement;
      onShowCorner(discussedBox);
      const shownBadge = await waitForElement(() => findBadge(objectId), longestWaitMilliseconds);
      // Not when the person has gone on meanwhile.
      if (document.activeElement === focusedBefore) {
        shownBadge?.focus({ preventScroll: true });
      }
    }
  }

  /** On the window, so it comes before the canvas's own Tab between tables. */
  function handleTab(event: KeyboardEvent) {
    const step = badgeTabStep(event, {
      ...tabStops,
      hasBadge: (objectId) => discussedBoxes.some((box) => box.objectId === objectId),
    });
    if (step === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (step.kind === "focus-badge") {
      void focusBadge(step.objectId);
    } else if (step.kind === "focus-table") {
      onFocusTable(step.tableId);
    } else {
      step.element.focus();
    }
  }
</script>

<svelte:window onkeydowncapture={discussedBoxes.length > 0 ? handleTab : undefined} />

{#each placedBadges as badge (badge.objectId)}
  <DiscussionBadge {badge} onOpen={() => onOpen(badge)} />
{/each}
