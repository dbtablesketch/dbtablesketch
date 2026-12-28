// Where the discussion badges are on the canvas (DS-03.3), in diagram units. A badge stands outside of
// its object, at the first place where it covers nothing else: above the top right corner, right of it,
// below the object, or above the names of the people who have it selected. Pure, no DOM.
import { fullDetailZoom } from "#lib/features/canvas/canvas-geometry.ts";
import { groupHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
import type { PlacedSelection } from "#lib/features/presence/selected-place.ts";

export type BadgeBox = { x: number; y: number; width: number; height: number };

/** A table, group or note with open discussions, as the canvas draws it. */
export type DiscussedBox = BadgeBox & {
  objectId: string;
  kind: "table" | "group" | "note";
  name: string;
  openCount: number;
  unreadCount: number;
  /** Whether the tools of a selected group or note are above it. */
  isTopTaken: boolean;
  isDimmed: boolean;
};

/** What no badge may cover, but the badge of the object it belongs to. */
export type BadgeObstacle = BadgeBox & { objectId: string };

/** A badge's top left corner, and its size on the canvas: its width in pixels times `scale`. */
export type PlacedBadge = DiscussedBox & {
  badgeX: number;
  badgeY: number;
  badgeWidth: number;
  scale: number;
};

/** In pixels from 50% up. */
export const badgeHeight = 18;
const distanceFromEdge = 1;
/** How far a badge right of its object reaches above it. */
const riseBesideCorner = 6;
/** Clear of a table's connection dots, and of the marks at its corners, which take the pointer. */
const distanceFromCorner = 12;

/** The number on a badge. */
export function badgeText(openCount: number): string {
  return openCount > 99 ? "99+" : String(openCount);
}

/** A badge's width in pixels: its border, padding and icon, the number, and the dot for unread. */
export function badgeWidthOf(openCount: number, unreadCount: number): number {
  return 28 + badgeText(openCount).length * 6.5 + (unreadCount > 0 ? 9 : 0);
}

/** Keeps a badge's size on the screen from 50% up; below that it gets smaller with the canvas. */
export function badgeScale(zoom: number): number {
  return 1 / Math.max(zoom, fullDetailZoom);
}

/** The part of a group's header with its icon, name and count; the rest of the strip is empty. */
export function groupNameBox(region: BadgeBox, name: string): BadgeBox {
  const letterWidth = 7.3;
  const width = 48 + (name.length + 3) * letterWidth;
  return {
    x: region.x,
    y: region.y,
    width: Math.min(region.width, width),
    height: groupHeaderHeight,
  };
}

/** In pixels, with the space below it. */
const nameHeight = 18;

/** How far the outlines of so many people reach around an object. */
const outlinesAround = (peopleCount: number, zoom: number) => 5 + ((peopleCount - 1) * 4) / zoom;

/** How far their names reach above it. */
const heightOfNames = (peopleCount: number, zoom: number) =>
  outlinesAround(peopleCount, zoom) + (2 + nameHeight) / zoom;

/**
 * About where the names of the people are who have selected an object (`other-selections.svelte`).
 * They keep their size at every zoom, so far out they are wider than the object.
 */
export function peopleNamesBox({ people, place }: PlacedSelection, zoom: number): BadgeBox {
  const mostNames = 3;
  const names = people.slice(0, mostNames).map(({ name }) => name);
  const widestName = 128;
  const nameWidths = names.map((name) => Math.min(widestName, name.length * 7 + 12) + 2);
  const width =
    (nameWidths.reduce((sum, nameWidth) => sum + nameWidth, 0) +
      (people.length > mostNames ? 32 : 0)) /
    zoom;
  const height = nameHeight / zoom;
  if (place.kind === "line") {
    const { x, y } = place.middle;
    return { x: x - width / 2, y: y - 12 / zoom - height, width, height };
  }
  if (place.kind === "row") {
    const y = place.y + place.height / 2 - height / 2;
    return { x: place.x + place.width + 10 / zoom, y, width, height };
  }
  const x = place.x - outlinesAround(names.length, zoom);
  return { x, y: place.y - heightOfNames(names.length, zoom), width, height };
}

/** The badges to draw in this view (`view` in diagram units). */
export function placeBadges(
  discussedBoxes: readonly DiscussedBox[],
  obstacles: readonly BadgeObstacle[],
  view: BadgeBox,
  zoom: number,
): PlacedBadge[] {
  const scale = badgeScale(zoom);
  // The farthest that a badge reaches from its object.
  const reach = (badgeWidthOf(100, 1) + distanceFromCorner) * scale + distanceFromCorner;
  const boxesNear = discussedBoxes.filter((box) => areMeeting(box, grownBy(view, reach)));
  if (boxesNear.length === 0) {
    return [];
  }
  const obstaclesNear = obstacles.filter((box) => areMeeting(box, grownBy(view, reach)));
  return boxesNear.flatMap((box) => {
    const badgeWidth = badgeWidthOf(box.openCount, box.unreadCount);
    const size = { width: badgeWidth * scale, height: badgeHeight * scale };
    const others = obstaclesNear.filter(({ objectId }) => objectId !== box.objectId);
    const place = freestOf(placesAround(box, size, scale, zoom), others);
    return areMeeting(place, view)
      ? [{ ...box, badgeX: place.x, badgeY: place.y, badgeWidth, scale }]
      : [];
  });
}

/** The places for a badge, the best one first. */
function placesAround(
  box: DiscussedBox,
  size: { width: number; height: number },
  scale: number,
  zoom: number,
): BadgeBox[] {
  // The dots keep their size on the screen, the marks theirs in the diagram.
  const inset = distanceFromCorner * Math.max(1, scale);
  const gap = distanceFromEdge * scale;
  const right = box.x + box.width;
  const x = right - inset - size.width;
  const beside = { ...size, x: right + inset, y: box.y - riseBesideCorner * scale };
  const below = { ...size, x, y: box.y + box.height + gap };
  const belowLeft = { ...below, x: box.x + inset };
  if (box.isTopTaken) {
    return [beside, below, belowLeft];
  }
  const aboveNames = box.y - heightOfNames(3, zoom) - gap - size.height;
  return [
    { ...size, x, y: box.y - gap - size.height },
    beside,
    below,
    belowLeft,
    { ...size, x, y: aboveNames },
  ];
}

/** The first place that covers nothing, or else the one that covers least. */
function freestOf(places: readonly BadgeBox[], obstacles: readonly BadgeBox[]): BadgeBox {
  let freest = places[0]!;
  let leastCovered = Number.POSITIVE_INFINITY;
  for (const place of places) {
    const covered = obstacles.reduce((sum, obstacle) => sum + sharedArea(place, obstacle), 0);
    if (covered === 0) {
      return place;
    }
    if (covered < leastCovered) {
      freest = place;
      leastCovered = covered;
    }
  }
  return freest;
}

function sharedArea(first: BadgeBox, second: BadgeBox): number {
  if (!areMeeting(first, second)) {
    return 0;
  }
  const width =
    Math.min(first.x + first.width, second.x + second.width) - Math.max(first.x, second.x);
  const height =
    Math.min(first.y + first.height, second.y + second.height) - Math.max(first.y, second.y);
  return width * height;
}

function areMeeting(first: BadgeBox, second: BadgeBox): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

function grownBy(box: BadgeBox, distance: number): BadgeBox {
  return {
    x: box.x - distance,
    y: box.y - distance,
    width: box.width + distance * 2,
    height: box.height + distance * 2,
  };
}
