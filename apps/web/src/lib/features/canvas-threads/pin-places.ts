// Where the pins of canvas threads are (DS-13), and where the bubble beside one is (DS-12.3). The places
// of pins are in diagram units, those of the bubble in pixels of the canvas. Pure, no DOM.
import type { BadgeBox } from "#lib/features/discussions/badge-places.ts";
import type {
  DiscussionAnchor,
  DiscussionParticipant,
} from "#lib/server-api/discussions-client.ts";

export type Place = { x: number; y: number };
export type Box = BadgeBox;

/** A discussion with a place on the canvas (D36). */
export type CanvasThread = {
  threadId: string;
  /** The table or group it is connected to, or the whole diagram for a free one. */
  anchor: DiscussionAnchor;
  /** From the top left corner of what it is connected to, and on the canvas for a free one. */
  pin: Place;
  /** Null when the account was deleted. */
  startedBy: DiscussionParticipant | null;
  answerCount: number;
  isUnread: boolean;
  isResolved: boolean;
};

/** What a pin can be connected to, as the canvas draws it. */
export type ConnectableObject = { kind: "table" | "group"; id: string; box: Box };

/** One pin as it is drawn: of one thread, or of all that it stands for (`gathered-pins.ts`). */
export type ShownPin = Place & { threads: readonly [CanvasThread, ...CanvasThread[]] };

/** In pixels at every zoom. The point at the bottom is the pin's place. */
export const pinWidth = 28;
export const pinHeight = 34;

const between = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, value));

/**
 * The spot of a pin on the canvas. On an object that is smaller than its place it is at the nearest
 * edge. `box` is null for a free pin, and for one whose object is not there.
 */
export function spotOfPin(pin: Place, box: Box | null): Place {
  return box === null
    ? pin
    : { x: box.x + between(pin.x, 0, box.width), y: box.y + between(pin.y, 0, box.height) };
}

/** The place of a pin put at this spot, as it is stored. */
export function placeOfPin(spot: Place, box: Box | null): Place {
  return box === null ? spot : { x: spot.x - box.x, y: spot.y - box.y };
}

/** What a pin at this spot is connected to: a table before the group around it, the topmost of each. */
export function connectableAt(
  spot: Place,
  objects: readonly ConnectableObject[],
): ConnectableObject | null {
  const under = objects.filter(({ box }) => isInside(spot, box));
  return (
    under.findLast(({ kind }) => kind === "table") ??
    under.findLast(({ kind }) => kind === "group") ??
    null
  );
}

/** A place for a new pin, and what its thread will be about. */
export type NewPin = { anchor: DiscussionAnchor; pin: Place };

const freeAnchor: DiscussionAnchor = { kind: "diagram" };

/**
 * A new pin at this spot, connected to what is there (DS-11.2). A sticky note connects nothing, so on
 * one it is free, also in a group (D36).
 */
export function newPinAt(
  spot: Place,
  objects: readonly ConnectableObject[],
  noteBoxes: readonly Box[],
): NewPin {
  const object = connectableAt(spot, objects);
  const isOnNote = object?.kind !== "table" && noteBoxes.some((box) => isInside(spot, box));
  return object === null || isOnNote
    ? { anchor: freeAnchor, pin: spot }
    : { anchor: { kind: object.kind, id: object.id }, pin: placeOfPin(spot, object.box) };
}

/** How far below its upper edge a pin put on an object by keyboard is: on a table's or a group's name. */
const distanceFromTop = 16;

/** A new pin on the selected object, for the keyboard (DS-11.5). */
export function newPinOnObject({ kind, id, box }: ConnectableObject): NewPin {
  return { anchor: { kind, id }, pin: placeOfPin(spotOnBox(box), box) };
}

/** The same spot on a sticky note, which it is not connected to. */
export const newPinOnNote = (box: Box): NewPin => ({ anchor: freeAnchor, pin: spotOnBox(box) });

const spotOnBox = ({ x, y, width, height }: Box): Place => ({
  x: x + width / 2,
  y: y + Math.min(distanceFromTop, height / 2),
});

/** The pins in the order of the threads, with those at one and the same spot as one. */
export function placePins(
  threads: readonly CanvasThread[],
  boxOf: (anchor: DiscussionAnchor) => Box | null,
): ShownPin[] {
  const pinsBySpot = new Map<string, ShownPin>();
  for (const thread of threads) {
    const { x, y } = spotOfPin(thread.pin, boxOf(thread.anchor));
    const spot = `${x} ${y}`;
    const known = pinsBySpot.get(spot);
    pinsBySpot.set(spot, { x, y, threads: known ? [...known.threads, thread] : [thread] });
  }
  return [...pinsBySpot.values()];
}

/** What a pin covers on the canvas at this zoom. */
export function boxOfPin({ x, y }: Place, zoom: number): Box {
  const width = pinWidth / zoom;
  const height = pinHeight / zoom;
  return { x: x - width / 2, y: y - height, width, height };
}

/** The pins of which something shows in this view. */
export function pinsInView(pins: readonly ShownPin[], view: Box, zoom: number): ShownPin[] {
  return pins.filter((pin) => {
    const { x, y, width, height } = boxOfPin(pin, zoom);
    return (
      x < view.x + view.width &&
      view.x < x + width &&
      y < view.y + view.height &&
      view.y < y + height
    );
  });
}

export const bubbleWidth = 320;
const mostBubbleHeight = 440;
/** Between the bubble and its pin, and between the bubble and the edge of the canvas. */
const distanceFromPin = 8;
const distanceFromEdge = 8;
/** From this width on there is room on one side of a pin, wherever it is. */
const widthForSides = 2 * (distanceFromEdge + bubbleWidth + distanceFromPin) + pinWidth;
/** What a thread needs above or below its pin, or beside it. */
const leastThreadHeight = 240;

type Size = { width: number; height: number };

/** Whether a thread can be read beside its pin, wherever that is on a canvas of this size. */
export function hasRoomForThread({ width, height }: Size): boolean {
  const heightBesidePin = 2 * distanceFromEdge + leastThreadHeight;
  return width >= widthForSides
    ? height >= heightBesidePin
    : width >= bubbleWidth + 2 * distanceFromEdge &&
        height >= 2 * (heightBesidePin - distanceFromEdge + distanceFromPin) + pinHeight;
}

/**
 * The top left corner of a bubble of this height, and how high it may become: right of the pin, else
 * left of it, else above or below, where there is more room. It is whole inside the canvas and never
 * over the pin. Which side it is on does not depend on its height, so it does not jump as it grows.
 */
export function placeBubble(
  pinBox: Box,
  canvas: Size,
  bubbleHeight: number,
): Place & { mostHeight: number } {
  const mostX = canvas.width - distanceFromEdge - bubbleWidth;
  const rightOfPin = pinBox.x + pinBox.width + distanceFromPin;
  const leftOfPin = pinBox.x - distanceFromPin - bubbleWidth;
  if (rightOfPin <= mostX || leftOfPin >= distanceFromEdge) {
    const mostHeight = Math.min(mostBubbleHeight, canvas.height - 2 * distanceFromEdge);
    const mostY = canvas.height - distanceFromEdge - Math.min(bubbleHeight, mostHeight);
    return {
      x: rightOfPin <= mostX ? Math.max(distanceFromEdge, rightOfPin) : Math.min(mostX, leftOfPin),
      y: between(pinBox.y, distanceFromEdge, Math.max(distanceFromEdge, mostY)),
      mostHeight,
    };
  }
  const x = between(
    pinBox.x + (pinBox.width - bubbleWidth) / 2,
    distanceFromEdge,
    Math.max(distanceFromEdge, mostX),
  );
  const bottomAbove = Math.min(canvas.height - distanceFromEdge, pinBox.y - distanceFromPin);
  const topBelow = Math.max(distanceFromEdge, pinBox.y + pinBox.height + distanceFromPin);
  const roomAbove = bottomAbove - distanceFromEdge;
  const roomBelow = canvas.height - distanceFromEdge - topBelow;
  if (roomAbove >= mostBubbleHeight || roomAbove >= roomBelow) {
    const mostHeight = Math.min(mostBubbleHeight, roomAbove);
    return { x, y: bottomAbove - Math.min(bubbleHeight, mostHeight), mostHeight };
  }
  return { x, y: topBelow, mostHeight: Math.min(mostBubbleHeight, roomBelow) };
}

const isInside = ({ x, y }: Place, box: Box): boolean =>
  x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
