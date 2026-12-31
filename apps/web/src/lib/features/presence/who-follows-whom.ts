// Who follows whom among everybody who is here (RT-08.5), so that nobody follows in a circle: not two
// people each other, and not more of them around. Every editor works it out from the same list.
import type { Id, LivePresentPerson } from "@dbtablesketch/core-protocol";

import { presenceMessages } from "./presence-messages.ts";
import type { PresentPerson } from "./present-people-list.ts";

/** One person and whom they follow. */
export type PersonFollowing = { userId: Id; followedUserId: Id | null };

export type WhoFollowsWhom = {
  followersOf: (userId: Id) => Id[];
  /**
   * The people between the two, when the first follows the second: none when it is directly. Null when
   * the first does not follow the second, also not around others.
   */
  peopleBetween: (userId: Id, followedUserId: Id) => Id[] | null;
  /** Who has to stop in the circle that the person is part of; null when there is none. */
  whoStops: (userId: Id) => Id | null;
};

/**
 * Everybody once, in the order of joining. Somebody with two tabs follows whom the tab that was heard of
 * last follows.
 */
export function listFollowings(
  tabs: readonly { person: LivePresentPerson; heardNumber: number }[],
): PersonFollowing[] {
  const latestTabs = new Map<Id, (typeof tabs)[number]>();
  for (const tab of tabs) {
    const { user_id: userId } = tab.person;
    const known = latestTabs.get(userId);
    // A key keeps its place in the map, which is that of the person's first tab.
    if (known === undefined || tab.heardNumber > known.heardNumber) {
      latestTabs.set(userId, tab);
    }
  }
  return [...latestTabs].map(([userId, { person }]) => ({
    userId,
    followedUserId: person.following,
  }));
}

/** `everybody` has each person once, in the order of joining, which is the same for every editor. */
export function whoFollowsWhom(everybody: readonly PersonFollowing[]): WhoFollowsWhom {
  const followedBy = new Map(everybody.map((person) => [person.userId, person.followedUserId]));

  function peopleBetween(userId: Id, followedUserId: Id): Id[] | null {
    const between: Id[] = [];
    let next = followedBy.get(userId) ?? null;
    while (next !== null && next !== followedUserId) {
      // A circle further on, which does not come by here.
      if (next === userId || between.includes(next)) {
        return null;
      }
      between.push(next);
      next = followedBy.get(next) ?? null;
    }
    return next === null ? null : between;
  }

  return {
    followersOf: (userId) =>
      everybody.filter((person) => person.followedUserId === userId).map((person) => person.userId),
    peopleBetween,
    whoStops: (userId) => {
      const others = peopleBetween(userId, userId);
      if (others === null) {
        return null;
      }
      // Two clicks at the same moment made it: whoever of them joined last stops (D3).
      const circle = everybody.filter(
        (person) => person.userId === userId || others.includes(person.userId),
      );
      return circle.at(-1)?.userId ?? null;
    },
  };
}

/** Why the person cannot be followed, in words: they follow this one already; null when they can. */
export function whyNotFollowed(
  { userId }: PresentPerson,
  ownUserId: Id,
  everybody: readonly PersonFollowing[],
  people: readonly PresentPerson[],
): string | null {
  const between = whoFollowsWhom(everybody).peopleBetween(userId, ownUserId);
  if (between === null) {
    return null;
  }
  if (between.length === 0) {
    return presenceMessages.followsYou;
  }
  const onlyOneBetween =
    between.length === 1 ? people.find((person) => person.userId === between[0]) : undefined;
  return onlyOneBetween === undefined
    ? presenceMessages.followsYouThroughOthers
    : presenceMessages.followsYouThrough(onlyOneBetween.name);
}
