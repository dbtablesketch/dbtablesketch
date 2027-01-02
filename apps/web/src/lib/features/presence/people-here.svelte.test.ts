// Who else is here, from the server's messages (RT-02.1 to RT-02.3, RT-02.8).
import type {
  LiveJoinedMessage,
  LivePeopleMessage,
  LivePresentPerson,
} from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { fakeTimer } from "#lib/features/live/live-session-steps.ts";

import { PeopleHere, stillPointerMilliseconds } from "./people-here.svelte.ts";
import { tabOf } from "./person-tab-steps.ts";

const ownTab = tabOf("own-1", "own");

function joinedWith(...others: LivePresentPerson[]): LiveJoinedMessage {
  return {
    type: "joined",
    revision: 1,
    access: "edit",
    connection_id: "own-1",
    user_id: "own",
    people: [...others, ownTab],
    discussion_count: 0,
  };
}

const newsOf = (...people: LivePresentPerson[]): LivePeopleMessage => ({
  type: "presence",
  people,
  left: [],
});

function peopleWith(...others: LivePresentPerson[]) {
  const timer = fakeTimer();
  const here = new PeopleHere(timer);
  here.take(joinedWith(...others));
  return { here, timer, userIds: () => here.people.map(({ userId }) => userId) };
}

describe("coming and going", () => {
  test("RT-02.1 the others are there in the order of joining, once for all their tabs", () => {
    const { here, userIds } = peopleWith(tabOf("sara-1", "sara"));
    here.take(newsOf(tabOf("omar-1", "omar"), tabOf("sara-2", "sara"), tabOf("own-2", "own")));
    expect(userIds()).toEqual(["sara", "omar"]);
  });

  test("RT-02.8 somebody is gone with their last tab, and all that was theirs", () => {
    const cursor = { x: 1, y: 2 };
    const { here, userIds } = peopleWith(
      tabOf("sara-1", "sara", { cursor, selection: ["users"] }),
      tabOf("sara-2", "sara"),
    );
    here.take({ type: "presence", people: [], left: ["sara-1"] });
    expect(userIds()).toEqual(["sara"]);
    expect(here.pointers).toEqual([]);
    expect(here.selections).toEqual([]);
    here.take({ type: "presence", people: [], left: ["sara-2"] });
    expect(userIds()).toEqual([]);
  });

  test("RT-09.5 a connection has its person, but not one's own or one that nobody told of", () => {
    const { here } = peopleWith(tabOf("sara-1", "sara"));
    expect(here.personOf("sara-1")?.userId).toBe("sara");
    expect(here.personOf("own-1")).toBeNull();
    expect(here.personOf("omar-1")).toBeNull();
    here.take({ type: "presence", people: [], left: ["sara-1"] });
    expect(here.personOf("sara-1")).toBeNull();
  });

  test("a connection in both lists has joined again and is there", () => {
    const { here, userIds } = peopleWith(tabOf("sara-1", "sara"));
    here.take({ type: "presence", people: [tabOf("sara-1", "sara")], left: ["sara-1"] });
    expect(userIds()).toEqual(["sara"]);
  });

  test("nobody is here without a connection, and joining again begins anew", () => {
    const { here, timer, userIds } = peopleWith(
      tabOf("sara-1", "sara", { cursor: { x: 1, y: 2 } }),
    );
    here.clear();
    expect(userIds()).toEqual([]);
    expect(here.pointers).toEqual([]);
    expect(timer.nextDelay).toBeNull();
    here.take(joinedWith(tabOf("omar-1", "omar")));
    expect(userIds()).toEqual(["omar"]);
  });
});

describe("pointers", () => {
  const at = (x: number, details: Partial<LivePresentPerson> = {}) =>
    tabOf("sara-1", "sara", { cursor: { x, y: 0 }, ...details });

  test("RT-02.2 a pointer goes after 30 seconds without moving and comes back with the next move", () => {
    const { here, timer } = peopleWith(at(1));
    timer.advance(stillPointerMilliseconds - 1);
    here.take(newsOf(at(2)));
    timer.advance(stillPointerMilliseconds - 1);
    expect(here.pointers).toMatchObject([{ connectionId: "sara-1", x: 2, y: 0 }]);
    timer.advance(1);
    expect(here.pointers).toEqual([]);
    // Something else of theirs is new, which is no move.
    here.take(newsOf(at(2, { selection: ["users"] })));
    expect(here.pointers).toEqual([]);
    here.take(newsOf(at(3)));
    expect(here.pointers).toHaveLength(1);
  });

  test("a move leaves the lists of people and selections as they are", () => {
    const { here } = peopleWith(at(1, { selection: ["users"] }));
    const { people, selections } = here;
    here.take(newsOf(at(2, { selection: ["users"] })));
    expect(here.people).toBe(people);
    expect(here.selections).toBe(selections);
    expect(here.pointers).toMatchObject([{ x: 2 }]);
  });
});

test("RT-02.5 what somebody sees is that of the tab heard of last that has a canvas", () => {
  const view = (x: number) => ({ x, y: 0, width: 10, height: 10 });
  const { here } = peopleWith(tabOf("sara-1", "sara", { view: view(1) }), tabOf("omar-1", "omar"));
  expect(here.peopleAtCanvas).toEqual(["sara"]);
  here.take(newsOf(tabOf("sara-2", "sara", { view: view(2) })));
  expect(here.viewOf("sara")).toEqual(view(2));
  here.take(newsOf(tabOf("sara-1", "sara", { view: view(3) }), tabOf("sara-2", "sara")));
  expect(here.viewOf("sara")).toEqual(view(3));
  here.take(newsOf(tabOf("sara-1", "sara")));
  expect(here.viewOf("sara")).toBeNull();
  expect(here.peopleAtCanvas).toEqual([]);
});

test("RT-02.4 where the others are in the code, and whether somebody came", () => {
  const code = { code_selection: { from: 3, to: 9 }, code_revision: 4 };
  const { here } = peopleWith(tabOf("sara-1", "sara", code), tabOf("omar-1", "omar"));
  expect(here.codeSelections).toMatchObject([
    { connectionId: "sara-1", from: 3, to: 9, revision: 4 },
  ]);
  const before = here.codeSelections;
  expect(here.take(newsOf(tabOf("omar-1", "omar", { cursor: { x: 1, y: 2 } })))).toBe(false);
  // A pointer that moves wakes nobody who follows the code.
  expect(here.codeSelections).toBe(before);
  expect(here.take(newsOf(tabOf("bea-1", "bea")))).toBe(true);
  here.clear();
  expect(here.codeSelections).toEqual([]);
});

test("RT-08.5 somebody with two tabs counts once, and follows whom the tab heard of last does", () => {
  const { here } = peopleWith(
    tabOf("sara-1", "sara", { following: "own" }),
    tabOf("sara-2", "sara", { following: "own" }),
  );
  const followerIds = () => here.followers.map(({ userId }) => userId);
  expect(followerIds()).toEqual(["sara"]);
  here.take(newsOf(tabOf("sara-1", "sara", { following: null })));
  expect(followerIds()).toEqual([]);
  here.take(newsOf(tabOf("sara-2", "sara", { following: "own", cursor: { x: 1, y: 2 } })));
  expect(followerIds()).toEqual(["sara"]);
  // A pointer that moves changes nothing of it.
  const { followers, followings } = here;
  here.take(newsOf(tabOf("sara-2", "sara", { following: "own", cursor: { x: 3, y: 2 } })));
  expect(here.followers).toBe(followers);
  expect(here.followings).toBe(followings);
  here.clear();
  expect(here.followers).toEqual([]);
});

test("RT-08.4 whether the watched person presents, and where they are, is told of the tab with the view", () => {
  const view = { x: 0, y: 0, width: 10, height: 10 };
  const { here } = peopleWith(tabOf("sara-1", "sara", { view, is_presenting: true }));
  here.watch("sara");
  expect(here.isWatchedPresenting).toBe(true);
  // Another tab of theirs has the code.
  here.take(newsOf(tabOf("sara-2", "sara", { place: "code" })));
  expect(here.isWatchedPresenting).toBe(true);
  expect(here.watchedPlaceAway).toBeNull();
  here.take(newsOf(tabOf("sara-1", "sara", { place: "docs" })));
  expect(here.isWatchedPresenting).toBe(false);
  expect(here.watchedPlaceAway).toBe("docs");
  here.watch(null);
  expect(here.watchedPlaceAway).toBeNull();
});
