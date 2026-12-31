import { expect, test } from "vitest";

import { millisecondsUntilNextLook, proposalStateAt } from "./proposal-expiry.ts";
import { describeTimeLeft } from "./proposal-time.ts";

const now = new Date("2026-12-30T12:00:00Z");
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
const after = (milliseconds: number) => new Date(now.getTime() + milliseconds).toISOString();

test("PR-02.1 an open proposal is expired from the second on that it names, and a closed one stays", () => {
  expect(proposalStateAt({ state: "open", expiresAt: after(1) }, now)).toBe("open");
  expect(proposalStateAt({ state: "open", expiresAt: after(0) }, now)).toBe("expired");
  for (const state of ["applied", "declined", "expired"] as const) {
    expect(proposalStateAt({ state, expiresAt: after(-day) }, now)).toBe(state);
  }
});

test("PR-02.1 the days left are whole days, and the last day has words of its own", () => {
  expect(describeTimeLeft(after(30 * day), now)).toBe("30 days left");
  // Just sent, a moment ago.
  expect(describeTimeLeft(after(30 * day - 5_000), now)).toBe("30 days left");
  expect(describeTimeLeft(after(2 * day), now)).toBe("2 days left");
  expect(describeTimeLeft(after(day), now)).toBe("1 day left");
  expect(describeTimeLeft(after(day - 1), now)).toBe("Less than a day left");
});

test("PR-02.1 the panel looks again when the next proposal expires, and each minute", () => {
  const openUntil = (milliseconds: number) =>
    ({ state: "open", expiresAt: after(milliseconds) }) as const;
  expect(millisecondsUntilNextLook([], now)).toBe(minute);
  expect(millisecondsUntilNextLook([openUntil(day)], now)).toBe(minute);
  expect(millisecondsUntilNextLook([openUntil(day), openUntil(5_000)], now)).toBe(5_000);
  // One that is over is not waited for again.
  expect(millisecondsUntilNextLook([openUntil(-1)], now)).toBe(minute);
  expect(millisecondsUntilNextLook([{ state: "declined", expiresAt: after(5_000) }], now)).toBe(
    minute,
  );
});
