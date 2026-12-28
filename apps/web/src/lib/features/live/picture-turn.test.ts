// Whose turn it is to send the pictures of a live diagram (RT-07.8), with a clock of the test's own.
import { expect, test } from "vitest";

import { fakeTimer } from "./live-session-steps.ts";
import {
  longestWaitMilliseconds,
  PictureTurn,
  quietMilliseconds,
  type PictureMoment,
} from "./picture-turn.ts";

function pictureTurn() {
  const timer = fakeTimer();
  const state = { sentCount: 0, moment: "now" as PictureMoment };
  const turn = new PictureTurn({
    send: () => (state.sentCount += 1),
    moment: () => state.moment,
    setTimer: timer.setTimer,
    clearTimer: timer.clearTimer,
  });
  return { turn, timer, state };
}

/** The editor's own change, stored and confirmed. */
function change(turn: PictureTurn): void {
  turn.changedHere();
  turn.confirmed();
}

test("RT-07.8 for changes by three people one of them sends the pictures, the last", () => {
  const people = [pictureTurn(), pictureTurn(), pictureTurn()];
  const [first, second, third] = people as [
    ReturnType<typeof pictureTurn>,
    ReturnType<typeof pictureTurn>,
    ReturnType<typeof pictureTurn>,
  ];
  const changeBy = (person: ReturnType<typeof pictureTurn>) => {
    for (const { turn } of people.filter((other) => other !== person)) {
      turn.changedByOther();
    }
    change(person.turn);
  };
  const advance = (milliseconds: number) =>
    people.forEach(({ timer }) => timer.advance(milliseconds));
  const sentCounts = () => people.map(({ state }) => state.sentCount);
  // Everybody has met somebody else.
  changeBy(second);
  changeBy(first);
  const before = sentCounts();

  for (const person of [first, second, third, first, third]) {
    changeBy(person);
    advance(quietMilliseconds - 1);
  }
  expect(sentCounts()).toEqual(before);
  advance(1);
  expect(sentCounts()).toEqual([before[0], before[1], before[2]! + 1]);
  advance(longestWaitMilliseconds);
  expect(sentCounts()).toEqual([before[0], before[1], before[2]! + 1]);
});

test("RT-07.8 with somebody else here a change waits, also when they have changed nothing yet", () => {
  const { turn, timer, state } = pictureTurn();
  turn.meetOthers();
  change(turn);
  timer.advance(quietMilliseconds - 1);
  change(turn);
  timer.advance(quietMilliseconds - 1);
  expect(state.sentCount).toBe(0);
  timer.advance(1);
  expect(state.sentCount).toBe(1);
});

test("alone each confirmed change is told at once, as a save is", () => {
  const { turn, timer, state } = pictureTurn();
  change(turn);
  change(turn);
  expect(state.sentCount).toBe(2);
  expect(turn.isWaiting).toBe(false);
  expect(timer.nextDelay).toBeNull();
});

test("one person who goes on changing sends them every minute", () => {
  const { turn, timer, state } = pictureTurn();
  turn.changedByOther();
  for (let second = 0; second < 60; second += 5) {
    change(turn);
    expect(state.sentCount).toBe(0);
    timer.advance(5_000);
  }
  expect(state.sentCount).toBe(1);
  expect(turn.isWaiting).toBe(false);
});

test("without a connection they wait, and somebody else's change takes the turn", () => {
  const { turn, timer, state } = pictureTurn();
  turn.changedByOther();
  change(turn);
  state.moment = "later";
  timer.advance(quietMilliseconds);
  expect(state.sentCount).toBe(0);
  expect(turn.isWaiting).toBe(true);
  // Back again, and nobody has changed anything since.
  state.moment = "now";
  timer.advance(quietMilliseconds);
  expect(state.sentCount).toBe(1);

  change(turn);
  state.moment = "later";
  timer.advance(quietMilliseconds);
  turn.changedByOther();
  state.moment = "now";
  timer.advance(quietMilliseconds);
  expect(state.sentCount).toBe(1);
});

test("whoever may not change the diagram any more sends none, and the next change does", () => {
  const { turn, timer, state } = pictureTurn();
  turn.changedByOther();
  change(turn);
  state.moment = "never";
  timer.advance(quietMilliseconds);
  turn.finish();
  expect(state.sentCount).toBe(0);
  expect(turn.isWaiting).toBe(false);

  state.moment = "now";
  change(turn);
  timer.advance(quietMilliseconds);
  expect(state.sentCount).toBe(1);
});

test("leaving the editor sends what waits at once, and nothing twice", () => {
  const { turn, timer, state } = pictureTurn();
  turn.finish();
  expect(state.sentCount).toBe(0);
  turn.changedByOther();
  change(turn);
  turn.finish();
  timer.advance(longestWaitMilliseconds);
  expect(state.sentCount).toBe(1);
});
