// Nobody follows in a circle (RT-08.5): who follows whom, what a click is told, and who stops.
import { expect, test } from "vitest";

import { listPresentPeople } from "./present-people-list.ts";
import { tabOf } from "./person-tab-steps.ts";
import { whoFollowsWhom, whyNotFollowed } from "./who-follows-whom.ts";

/** Everybody in the order of joining, each with whom they follow. */
function everybodyWith(followings: Record<string, string | null>) {
  return Object.entries(followings).map(([userId, followedUserId]) => ({
    userId,
    followedUserId,
  }));
}

/** Why Ada cannot follow each of the others. */
function reasonsForAda(followings: Record<string, string | null>) {
  const everybody = everybodyWith(followings);
  const people = listPresentPeople(
    everybody.map(({ userId }) => tabOf(`${userId}-1`, userId)),
    "ada",
  );
  return Object.fromEntries(
    people.map((person) => [person.userId, whyNotFollowed(person, "ada", everybody, people)]),
  );
}

test("RT-08.5 the followers of a person are those who follow them, not those around others", () => {
  const { followersOf } = whoFollowsWhom(
    everybodyWith({ ada: null, sara: "ada", omar: "sara", lina: "ada" }),
  );
  expect(followersOf("ada")).toEqual(["sara", "lina"]);
  expect(followersOf("sara")).toEqual(["omar"]);
  expect(followersOf("omar")).toEqual([]);
});

test("RT-08.5 somebody who follows this person, also around others, cannot be followed", () => {
  expect(reasonsForAda({ sara: "ada", omar: "sara", lina: "omar", bea: null, ada: null })).toEqual({
    sara: "Follows you",
    omar: "Follows sara Example, who follows you",
    lina: "Follows you through others",
    bea: null,
  });
});

test("RT-08.5 a circle of others, and somebody who is gone, keep nobody from being followed", () => {
  // Omar and Lina follow each other for a moment, and Sara follows one of them.
  expect(
    reasonsForAda({ ada: null, sara: "omar", omar: "lina", lina: "omar", bea: "gone" }),
  ).toEqual({ sara: null, omar: null, lina: null, bea: null });
});

test("RT-08.5 in a circle of three exactly one stops, who joined last", () => {
  const { whoStops } = whoFollowsWhom(
    everybodyWith({ ada: "sara", omar: "ada", bea: "omar", sara: "omar", lina: null }),
  );
  for (const userId of ["ada", "omar", "sara"]) {
    expect(whoStops(userId), userId).toBe("sara");
  }
  // Bea follows somebody in it and is no part of it.
  expect(whoStops("bea")).toBeNull();
  expect(whoStops("lina")).toBeNull();
});

test("RT-08.5 without a circle nobody stops", () => {
  const { whoStops } = whoFollowsWhom(everybodyWith({ ada: "sara", sara: "omar", omar: null }));
  for (const userId of ["ada", "sara", "omar"]) {
    expect(whoStops(userId), userId).toBeNull();
  }
});
