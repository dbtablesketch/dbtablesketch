// Following in the design preview (`?show=following`, RT-08): what the pretend people look at, and who
// follows whom.
import type { PlaceAwayFromCanvas } from "#lib/features/presence/presence-messages.ts";
import type { PresentPerson } from "#lib/features/presence/present-people-list.ts";
import { presenceMessages } from "#lib/features/presence/presence-messages.ts";

import { previewOwnUserId } from "./preview-people-here.ts";

type View = { x: number; y: number; width: number; height: number };

/** The middle of what somebody looks at, its size, and how far they pan and zoom. */
type PreviewView = { x: number; y: number; width: number; height: number; reach: number };

const views: Record<string, PreviewView> = {
  sara: { x: 480, y: 330, width: 900, height: 560, reach: 180 },
  // A tall window, which is wholly in view all the same (RT-08.2).
  omar: { x: 790, y: 330, width: 420, height: 760, reach: 60 },
};
const viewOfOthers: PreviewView = { x: 300, y: 420, width: 1100, height: 700, reach: 120 };

const placesAway: Record<string, PlaceAwayFromCanvas> = { finn: "code", cleo: "docs" };

/** Lina and Bea follow this person, and Gus follows Lina. */
const followedBy: Record<string, string> = {
  lina: previewOwnUserId,
  bea: previewOwnUserId,
  gus: "lina",
};

const roundMilliseconds = 16_000;

/** What the person sees after so long; null while they are away from the canvas. */
export function previewViewOf(userId: string, milliseconds: number): View | null {
  if (placesAway[userId] !== undefined) {
    return null;
  }
  const view = views[userId] ?? viewOfOthers;
  const angle = (milliseconds * 2 * Math.PI) / roundMilliseconds;
  const size = 1 + 0.2 * Math.sin(angle);
  const width = view.width * size;
  const height = view.height * size;
  return {
    x: view.x + Math.sin(angle) * view.reach - width / 2,
    y: view.y + ((1 - Math.cos(angle)) * view.reach) / 2 - height / 2,
    width,
    height,
  };
}

export function previewPlaceAway(userId: string): PlaceAwayFromCanvas | null {
  return placesAway[userId] ?? null;
}

export function previewFollowersOf(people: readonly PresentPerson[]): PresentPerson[] {
  return people.filter(({ userId }) => followedBy[userId] === previewOwnUserId);
}

/** Why following the person would make a circle (RT-08.5); null when it would not. */
export function whyNotFollowedInPreview(
  { userId }: PresentPerson,
  people: readonly PresentPerson[],
): string | null {
  const followedId = followedBy[userId];
  if (followedId === undefined) {
    return null;
  }
  if (followedId === previewOwnUserId) {
    return presenceMessages.followsYou;
  }
  const between = people.find((person) => person.userId === followedId);
  return between && followedBy[between.userId] === previewOwnUserId
    ? presenceMessages.followsYouThrough(between.name)
    : null;
}
