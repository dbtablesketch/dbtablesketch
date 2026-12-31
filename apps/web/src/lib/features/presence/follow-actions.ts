// "Follow <name>" in the command palette (RT-08.1), for each person who can be followed, and "Stop
// following <name>" for the one who is.
import type { PaletteAction } from "#lib/features/canvas-ui/command-palette-entries.ts";

import { presenceMessages } from "./presence-messages.ts";
import type { PresentPerson } from "./present-people-list.ts";

export type FollowActionsOptions = {
  people: readonly PresentPerson[];
  followedUserId: string | null;
  onFollow: (person: PresentPerson) => void;
  onStop: () => void;
  /** Why the person cannot be followed; null when they can. */
  whyNotFollowed?: (person: PresentPerson) => string | null;
};

export function followActions({
  people,
  followedUserId,
  onFollow,
  onStop,
  whyNotFollowed = () => null,
}: FollowActionsOptions): PaletteAction[] {
  return people.flatMap((person): PaletteAction[] => {
    const key = `follow:${person.userId}`;
    if (person.userId === followedUserId) {
      return [{ key, label: presenceMessages.stopFollowing(person.name), run: onStop }];
    }
    return whyNotFollowed(person) === null
      ? [{ key, label: presenceMessages.follow(person.name), run: () => onFollow(person) }]
      : [];
  });
}
