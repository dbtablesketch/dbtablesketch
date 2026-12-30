// Following a person (RT-08.1 to RT-08.5): whose view the canvas gets, when it presents along, and what
// ends it.
import type { LivePresentPerson } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { fakeTimer } from "#lib/features/live/live-session-steps.ts";
import { ViewportState, type Viewport } from "#lib/state/viewport-state.svelte.ts";

import { followActions } from "./follow-actions.ts";
import { FollowedPerson } from "./followed-person.svelte.ts";
import { PeopleHere } from "./people-here.svelte.ts";
import { tabOf } from "./person-tab-steps.ts";

beforeEach(() => vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) }));
afterEach(() => vi.unstubAllGlobals());

const viewAt = (x: number) => ({ x, y: 0, width: 500, height: 400 });

/**
 * Sara and Omar are here, and this person, who joined last unless `isOwnFirst`, has a canvas of 1000 by
 * 800.
 */
function following({ isOwnFirst = false } = {}) {
  const others = new PeopleHere(fakeTimer());
  others.take({
    type: "joined",
    revision: 1,
    access: "edit",
    connection_id: "own-1",
    user_id: "own",
    people: [
      ...(isOwnFirst ? [tabOf("own-1", "own")] : []),
      tabOf("sara-1", "sara", { view: viewAt(0) }),
      tabOf("omar-1", "omar", { view: viewAt(5000) }),
      ...(isOwnFirst ? [] : [tabOf("own-1", "own")]),
    ],
    discussion_count: 0,
  });
  const moves: Viewport[] = [];
  const viewport = new ViewportState(null);
  viewport.attach({ setViewport: (move) => moves.push(move), isLargeDiagram: () => false });
  viewport.resize(1000, 800);
  const messages: string[] = [];
  const canvas = { isOnPage: true };
  const presentation = { isOn: false, isCovered: false, startCount: 0 };
  const followedPerson = new FollowedPerson({
    others,
    viewport,
    isCanvasOnPage: () => canvas.isOnPage,
    presentation: {
      isPresenting: () => presentation.isOn,
      canStart: () => !presentation.isCovered,
      start: () => {
        presentation.isOn = true;
        presentation.startCount += 1;
      },
      stop: () => (presentation.isOn = false),
    },
    tell: (message) => messages.push(message),
  });
  const hear = (people: LivePresentPerson[], left: string[] = []) => {
    others.take({ type: "presence", people, left });
    followedPerson.takePeople(true);
    followedPerson.showTheirView();
    followedPerson.presentAlong();
  };
  const [sara, omar] = others.people;
  return {
    others,
    viewport,
    moves,
    messages,
    canvas,
    presentation,
    followedPerson,
    hear,
    sara: sara!,
    omar: omar!,
  };
}

test("RT-08.1 RT-08.2 the canvas gets each view of the followed person, and of nobody else", () => {
  const { followedPerson, hear, moves, sara, omar } = following();
  followedPerson.showTheirView();
  expect(moves).toEqual([]);
  followedPerson.follow(sara);
  followedPerson.showTheirView();
  expect(moves).toEqual([{ x: 0, y: 0, zoom: 2 }]);
  hear([tabOf("sara-1", "sara", { view: viewAt(100) })]);
  expect(moves.at(-1)).toEqual({ x: -200, y: 0, zoom: 2 });

  followedPerson.follow(omar);
  hear([tabOf("sara-1", "sara", { view: viewAt(200) })]);
  expect(followedPerson.followed?.userId).toBe("omar");
  expect(moves.at(-1)).toEqual({ x: -10_000, y: 0, zoom: 2 });

  followedPerson.stop();
  const moveCount = moves.length;
  hear([tabOf("omar-1", "omar", { view: viewAt(300) })]);
  expect(followedPerson.followed).toBeNull();
  expect(moves).toHaveLength(moveCount);
});

test("RT-08.2 only a new view of the followed person is news for following", () => {
  const { followedPerson, hear, others, sara } = following();
  followedPerson.follow(sara);
  const { watchedView } = others;
  hear([
    tabOf("sara-1", "sara", { view: viewAt(0), cursor: { x: 1, y: 2 } }),
    tabOf("omar-1", "omar", { view: viewAt(700) }),
  ]);
  expect(others.watchedView).toBe(watchedView);
});

test("RT-08.3 a move of one's own ends following", () => {
  const { followedPerson, sara, viewport } = following();
  followedPerson.follow(sara);
  viewport.zoomIn();
  expect(followedPerson.followed).toBeNull();
  expect(viewport.isFollowing).toBe(false);
});

test("RT-08.3 following ends with a message when the person leaves or the connection is lost", () => {
  const { followedPerson, hear, messages, omar, others, sara } = following();
  followedPerson.follow(sara);
  hear([], ["omar-1"]);
  expect(followedPerson.followed?.userId).toBe("sara");
  expect(messages).toEqual([]);
  // Somebody who has left is not followed any more.
  followedPerson.follow(omar);
  expect(followedPerson.followed?.userId).toBe("sara");

  hear([], ["sara-1"]);
  expect(followedPerson.followed).toBeNull();
  expect(messages).toEqual(["sara Example left, so you no longer follow them."]);

  hear([tabOf("sara-2", "sara", { view: viewAt(0) })]);
  followedPerson.follow(sara);
  others.clear();
  followedPerson.takePeople(false);
  expect(followedPerson.followed).toBeNull();
  expect(messages.at(-1)).toBe("The connection is lost, so you no longer follow sara Example.");
  expect(messages).toHaveLength(2);
});

test("RT-08.4 the canvas stays while the person has none, or there is none here", () => {
  const { canvas, followedPerson, hear, moves, sara } = following();
  followedPerson.follow(sara);
  followedPerson.showTheirView();
  for (const place of ["code", "docs", "other"] as const) {
    hear([tabOf("sara-1", "sara", { place })]);
    expect(moves).toHaveLength(1);
    expect(followedPerson.whereTheyAre).toBe(place);
  }
  canvas.isOnPage = false;
  hear([tabOf("sara-1", "sara", { view: viewAt(50) })]);
  expect(moves).toHaveLength(1);
  expect(followedPerson.whereTheyAre).toBeNull();
  canvas.isOnPage = true;
  followedPerson.showTheirView();
  expect(moves).toHaveLength(2);
});

test("RT-08.1 the command palette follows each person who can be, and stops", () => {
  const { others } = following();
  const chosen: string[] = [];
  const actions = followActions({
    people: others.people,
    followedUserId: "omar",
    onFollow: ({ userId }) => chosen.push(userId),
    onStop: () => chosen.push("stop"),
  });
  expect(actions.map(({ label }) => label)).toEqual([
    "Follow sara Example",
    "Stop following omar Example",
  ]);
  for (const { run } of actions) {
    run();
  }
  expect(chosen).toEqual(["sara", "stop"]);
  const noActions = followActions({
    people: others.people,
    followedUserId: null,
    onFollow: () => undefined,
    onStop: () => undefined,
    whyNotFollowed: () => "Follows you",
  });
  expect(noActions).toEqual([]);
});

const presenting = (x: number) => tabOf("sara-1", "sara", { view: viewAt(x), is_presenting: true });
const notPresenting = tabOf("sara-1", "sara", { view: viewAt(0) });

test("RT-08.4 this person presents while the followed one does, and goes back when they stop", () => {
  const { followedPerson, hear, presentation, sara } = following();
  hear([presenting(0)]);
  expect(presentation.isOn).toBe(false);
  followedPerson.follow(sara);
  followedPerson.presentAlong();
  expect(presentation.isOn).toBe(true);
  hear([presenting(50)]);
  expect(presentation.startCount).toBe(1);
  hear([notPresenting]);
  expect(presentation.isOn).toBe(false);
  expect(followedPerson.followed?.userId).toBe("sara");
  // Again, and then they are gone.
  hear([presenting(0)]);
  expect(presentation.isOn).toBe(true);
  hear([], ["sara-1"]);
  expect(presentation.isOn).toBe(false);
});

test("RT-08.4 who presented before goes on when the followed person stops", () => {
  const { followedPerson, hear, presentation, sara } = following();
  presentation.isOn = true;
  followedPerson.follow(sara);
  hear([presenting(0)]);
  hear([notPresenting]);
  expect(presentation).toMatchObject({ isOn: true, startCount: 0 });
});

test("RT-08.4 a presentation goes on when only following ends, or the connection is lost", () => {
  const { followedPerson, hear, others, presentation, sara, viewport } = following();
  followedPerson.follow(sara);
  hear([presenting(0)]);
  viewport.zoomIn();
  followedPerson.presentAlong();
  expect(followedPerson.followed).toBeNull();
  hear([notPresenting]);
  expect(presentation.isOn).toBe(true);

  presentation.isOn = false;
  hear([presenting(0)]);
  followedPerson.follow(sara);
  followedPerson.presentAlong();
  others.clear();
  followedPerson.takePeople(false);
  followedPerson.presentAlong();
  expect(presentation.isOn).toBe(true);
});

test("RT-08.4 presenting waits while the docs or two versions are in front", () => {
  const { followedPerson, hear, presentation, sara } = following();
  presentation.isCovered = true;
  followedPerson.follow(sara);
  hear([presenting(0)]);
  expect(presentation.isOn).toBe(false);
  presentation.isCovered = false;
  followedPerson.presentAlong();
  expect(presentation.isOn).toBe(true);
});

const followingOwn = (userId: string, followedUserId: string | null) =>
  tabOf(`${userId}-1`, userId, { view: viewAt(0), following: followedUserId });

test("RT-08.5 somebody who follows this person is not followed, also around another", () => {
  const { followedPerson, hear, omar, others, sara } = following();
  hear([followingOwn("sara", "own"), followingOwn("omar", "sara")]);
  expect(others.followers.map(({ userId }) => userId)).toEqual(["sara"]);
  for (const person of [sara, omar]) {
    expect(followedPerson.whyNotFollowed(person)).not.toBeNull();
    followedPerson.follow(person);
    expect(followedPerson.followed).toBeNull();
  }
  hear([followingOwn("sara", null)]);
  expect(others.followers).toEqual([]);
  followedPerson.follow(omar);
  expect(followedPerson.followed?.userId).toBe("omar");
});

test("RT-08.5 of two who click at the same moment only who joined last stops, with a message", () => {
  for (const isOwnFirst of [false, true]) {
    const { followedPerson, hear, messages, sara } = following({ isOwnFirst });
    followedPerson.follow(sara);
    // Their message was on its way when this person clicked.
    hear([followingOwn("sara", "own")]);
    expect(followedPerson.followed?.userId ?? null).toBe(isOwnFirst ? "sara" : null);
    expect(messages).toEqual(
      isOwnFirst ? [] : ["sara Example began to follow you too, so you no longer follow them."],
    );
  }
});

test("RT-08.5 a circle of three made at the same moment ends with who joined last", () => {
  const { followedPerson, hear, messages, sara } = following();
  followedPerson.follow(sara);
  hear([followingOwn("omar", "own"), followingOwn("sara", "omar")]);
  expect(followedPerson.followed).toBeNull();
  expect(messages).toEqual([
    "sara Example began to follow you through others, so you no longer follow them.",
  ]);
});
