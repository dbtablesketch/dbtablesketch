<!--
  The discussion badges over the canvas (DS-03), those in view, drawn in diagram units inside the zoomed
  layer of either canvas. The canvas says where its objects are; a change of a number draws this layer
  again and no table.
-->
<script lang="ts">
  import { waitForElement } from "#lib/features/canvas-ui/canvas-table-keys.ts";

  import {
    badgesInView,
    isWhollyInView,
    placeBadges,
    type BadgeBox,
    type BadgeObstacle,
    type DiscussedBox,
  } from "./badge-places.ts";
  import {
    badgeAttribute,
    badgeTabStep,
    tabPressOf,
    type BadgeTabStops,
  } from "./badge-tab-step.ts";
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

  // In two steps, so a pan only chooses among the badges.
  const placedBadges = $derived(placeBadges(discussedBoxes, obstacles, zoom));
  const shownBadges = $derived(badgesInView(placedBadges, view));

  /** As long as the canvas may take to move there. */
  const longestWaitMilliseconds = 1000;

  const findBadge = (objectId: string) =>
    document.querySelector<HTMLElement>(`[${badgeAttribute}="${CSS.escape(objectId)}"]`);

  /**
   * Moves the canvas to the object's corner and waits for what comes into the page there; null also when
   * the person has gone on meanwhile.
   */
  async function findAtCorner(
    objectId: string,
    find: () => HTMLElement | null,
  ): Promise<HTMLElement | null> {
    const discussedBox = discussedBoxes.find((box) => box.objectId === objectId);
    if (!discussedBox) {
      return null;
    }
    const focusedBefore = document.activeElement;
    onShowCorner(discussedBox);
    const found = await waitForElement(find, longestWaitMilliseconds);
    return document.activeElement === focusedBefore ? found : null;
  }

  async function focusBadge(objectId: string) {
    const isShown = shownBadges.some(
      (badge) => badge.objectId === objectId && isWhollyInView(badge, view),
    );
    const find = () => findBadge(objectId);
    const badge = isShown ? find() : await findAtCorner(objectId, find);
    // The canvas moves by itself; scrolled by the browser it would be out of its place.
    badge?.focus({ preventScroll: true });
  }

  /** Whether a badge has a part in the step; the browser takes it otherwise. */
  function takeStep(target: HTMLElement, direction: 1 | -1): boolean {
    const step = badgeTabStep(target, direction, {
      ...tabStops,
      hasBadge: (objectId) => discussedBoxes.some((box) => box.objectId === objectId),
    });
    switch (step?.kind) {
      case undefined:
        return false;
      case "focus-badge":
        void focusBadge(step.objectId);
        return true;
      case "focus-table":
        onFocusTable(step.tableId);
        return true;
      case "focus-element":
        step.element.focus();
        return true;
      case "draw-object":
        void findAtCorner(step.objectId, () => tabStops.stopOf(step.objectId)).then((stop) => {
          if (stop !== null) {
            takeStep(target, direction);
          }
        });
        return true;
    }
  }

  /** On the window, so it comes before the canvas's own Tab between tables. */
  function handleTab(event: KeyboardEvent) {
    const press = tabPressOf(event);
    if (press !== null && takeStep(press.target, press.direction)) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
</script>

<svelte:window onkeydowncapture={discussedBoxes.length > 0 ? handleTab : undefined} />

{#each shownBadges as badge (badge.objectId)}
  <DiscussionBadge {badge} onOpen={() => onOpen(badge)} />
{/each}
