// The words about who else has the diagram open (RT-02).

import type { LivePlace } from "@dbtablesketch/core-protocol";

/** What somebody has in front of them in place of the canvas. */
export type PlaceAwayFromCanvas = Exclude<LivePlace, "canvas">;

export const presenceMessages = {
  /** Names the avatars in the top bar as a group. */
  peopleHere: "People here",
  /** Somebody who gave no name. */
  somebody: "Somebody",
  guest: "Guest",
  /** Said in an avatar's tooltip; who may edit has no words there. */
  levels: {
    view: "Can view",
    comment: "Can comment",
  },
  /** Why a click on an avatar goes nowhere: they read the code or the docs, or left the tab at it. */
  notAtCanvas: "Not at the canvas now",
  /** An avatar's name for a screen reader (RT-02.9). */
  isEditing: (name: string) => `${name}, editing`,
  isViewing: (name: string) => `${name}, viewing`,
  /** Following a person (RT-08). */
  follow: (name: string) => `Follow ${name}`,
  following: (name: string) => `Following ${name}`,
  isFollowed: "Following",
  stop: "Stop",
  stopFollowing: (name: string) => `Stop following ${name}`,
  /** Said when following ended without this person. */
  followedLeft: (name: string) => `${name} left, so you no longer follow them.`,
  followedInCircle: (name: string) =>
    `${name} began to follow you too, so you no longer follow them.`,
  followedInLargerCircle: (name: string) =>
    `${name} began to follow you through others, so you no longer follow them.`,
  followedLost: (name: string) => `The connection is lost, so you no longer follow ${name}.`,
  clickToFollow: "Click to follow",
  clickToStop: "Click to stop following",
  /** In the frame, while there is no canvas to follow. */
  awayFromCanvas: {
    code: "In the code now",
    docs: "In the docs now",
    other: "Not at the canvas now",
  } satisfies Record<PlaceAwayFromCanvas, string>,
  /** Why somebody cannot be followed: two people never follow each other, also not around others. */
  followsYou: "Follows you",
  followsYouThrough: (name: string) => `Follows ${name}, who follows you`,
  followsYouThroughOthers: "Follows you through others",
  /** How many follow this person; the number alone shows. */
  followerCount: (count: number) =>
    count === 1 ? "1 person follows you" : `${count} people follow you`,
  followersLabel: (names: readonly string[]) =>
    `${presenceMessages.followerCount(names.length)}: ${names.join(", ")}`,
  /** In the View menu. */
  showOtherCursors: "Show other cursors",
  /** In Restore's question (RT-07.6). */
  areEditing: (names: readonly string[]) => {
    const [first = "", second = ""] = names;
    if (names.length < 2) {
      return `${first} is editing this diagram.`;
    }
    const others = names.length === 2 ? second : `${names.length - 1} others`;
    return `${first} and ${others} are editing this diagram.`;
  },
  /** The people without an avatar of their own; the button shows the start of it. */
  more: (count: number) => `+${count}`,
  moreLabel: (count: number) => `+${count} more people here`,
  /** On a narrow screen, in place of the avatars. */
  countHere: (count: number) => `${count} here`,
};
