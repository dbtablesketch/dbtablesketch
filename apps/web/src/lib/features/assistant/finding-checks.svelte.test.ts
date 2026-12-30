// When the findings are checked (AI-04.5): after each change of the diagram, seldom, and only while the
// panel is shown.
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { AnswerChanges } from "./assistant-chat-state.svelte.ts";
import type { FindingCheck, FindingPlace } from "./assistant-chat.ts";
import { FindingChecks, shortestPauseMilliseconds } from "./finding-checks.svelte.ts";

const placeOf = (position: number): FindingPlace => ({ answerId: "answer", position });
const isOpen: FindingCheck = { state: "open", listed: null };

function openChecks(findingCount = 2) {
  const places = Array.from({ length: findingCount }, (_, position) => placeOf(position));
  const listeners = new Set<() => void>();
  const core = { answer: isOpen as FindingCheck, milliseconds: 0 };
  const check = vi.fn(async (changes: AnswerChanges, isListed: boolean): Promise<FindingCheck> => {
    const { answer, milliseconds } = core;
    await new Promise((resolve) => setTimeout(resolve, milliseconds));
    void changes;
    return isListed ? { ...answer } : answer;
  });
  const checks = new FindingChecks({
    places: () => places,
    changesOf: (place) =>
      places.some(({ position }) => position === place.position)
        ? { operations: [], needsIds: false, names: { position: String(place.position) } }
        : null,
    check,
    followDiagram: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const changeDiagram = () => listeners.forEach((listener) => listener());
  return { changeDiagram, check, checks, core, listeners, places };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

test("AI-04.5 every finding is checked when the panel is shown and after a change, at most once a second", async () => {
  const { changeDiagram, check, checks, core } = openChecks();
  expect(checks.checkOf(placeOf(0))).toBeNull();
  const stop = checks.follow();
  await vi.advanceTimersByTimeAsync(10);
  expect(check).toHaveBeenCalledTimes(2);
  expect(checks.checkOf(placeOf(1))).toEqual(isOpen);

  core.answer = { state: "done" };
  for (let change = 0; change < 20; change += 1) {
    changeDiagram();
    await vi.advanceTimersByTimeAsync(10);
  }
  expect(check).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(shortestPauseMilliseconds);
  expect(check).toHaveBeenCalledTimes(4);
  expect(checks.checkOf(placeOf(0))).toEqual({ state: "done" });
  // Without another change nothing is asked.
  await vi.advanceTimersByTimeAsync(10_000);
  expect(check).toHaveBeenCalledTimes(4);
  stop();
});

test("AI-04.5 nothing is checked while the panel is away", async () => {
  const { changeDiagram, check, checks, listeners } = openChecks();
  checks.noteChange();
  await vi.advanceTimersByTimeAsync(5000);
  expect(check).not.toHaveBeenCalled();
  const stop = checks.follow();
  stop();
  changeDiagram();
  await vi.advanceTimersByTimeAsync(5000);
  expect(check).not.toHaveBeenCalled();
  expect(listeners.size).toBe(0);
});

test("AI-04.5 after a round that took long the core has as long for something else", async () => {
  const { changeDiagram, check, checks, core } = openChecks(3);
  core.milliseconds = 1000;
  const stop = checks.follow();
  await vi.advanceTimersByTimeAsync(1500);
  // One after the other, and not started anew by a change.
  changeDiagram();
  expect(check).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1500);
  expect(check).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(2900);
  expect(check).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(200);
  expect(check).toHaveBeenCalledTimes(4);
  stop();
});

test("AI-04.2 the changes are listed for an open card only, and an earlier answer does not replace a later one", async () => {
  const { check, checks, core } = openChecks(1);
  core.milliseconds = 500;
  const stop = checks.follow();
  await vi.advanceTimersByTimeAsync(10);
  core.milliseconds = 100;
  core.answer = { state: "unfit", problem: "Gone" };
  const stopListing = checks.list(placeOf(0));
  await vi.advanceTimersByTimeAsync(150);
  expect(check.mock.calls.map(([, isListed]) => isListed)).toEqual([false, true]);
  expect(checks.checkOf(placeOf(0))).toEqual({ state: "unfit", problem: "Gone" });
  await vi.advanceTimersByTimeAsync(500);
  expect(checks.checkOf(placeOf(0))).toEqual({ state: "unfit", problem: "Gone" });
  stopListing();
  checks.noteChange();
  await vi.advanceTimersByTimeAsync(2000);
  expect(check.mock.lastCall?.[1]).toBe(false);
  stop();
});

test("AI-04.5 a finding that is not there any more is forgotten", async () => {
  const { checks, places } = openChecks(2);
  const stop = checks.follow();
  await vi.advanceTimersByTimeAsync(10);
  expect(checks.checkOf(placeOf(1))).toEqual(isOpen);
  places.pop();
  checks.noteChange();
  await vi.advanceTimersByTimeAsync(2000);
  expect(checks.checkOf(placeOf(1))).toBeNull();
  expect(checks.checkOf(placeOf(0))).toEqual(isOpen);
  stop();
});
