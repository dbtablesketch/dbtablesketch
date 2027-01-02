// Which part of a long task counts for the pictures (PF-04.1), read from tasks as CI met them, with
// the times counted from the task. It needs no page, and is not a `.spec.ts`, since each of those
// holds a budget (scripts/performance-budgets.test.ts).
import { expect, test } from "@playwright/test";

import type { TypingRound } from "./code-typing-pages";
import { longestPictureTaskOf, type PictureSpan } from "./picture-recorder";

type LongFrame = TypingRound["longFrames"][number];

const script = (invoker: string, startedAt: number, milliseconds: number) => ({
  invoker,
  functionName: "",
  place: "",
  startedAt,
  milliseconds,
  forcedLayoutMilliseconds: 0,
});

/** A round with one long task, which begins at 1,000 ms, and the frame that it is in. */
const roundWith = (
  taskMilliseconds: number,
  frame: Pick<LongFrame, "scripts" | "styleAndLayoutStartedAt">,
): TypingRound => ({
  steps: [{ name: "typing", startedAt: 0 }],
  longTasks: [{ startedAt: 1000, milliseconds: taskMilliseconds }],
  longFrames: [{ startedAt: 1000, milliseconds: taskMilliseconds + 1, ...frame }],
});

const decoding: PictureSpan = {
  name: "decoding",
  startedAt: 990,
  milliseconds: 80,
  isWaitedFor: true,
};

test("a letter typed in the code is the editor's own", () => {
  const round = roundWith(62, {
    styleAndLayoutStartedAt: null,
    scripts: [script("DOMWindow.onkeydown", 1001, 7), script("DIV.oninput", 1009, 53)],
  });
  expect(longestPictureTaskOf(round, [])).toBe(2);
});

test("styling and painting the page is not the pictures', while none is drawn", () => {
  const round = roundWith(59, { styleAndLayoutStartedAt: 1002, scripts: [] });
  expect(longestPictureTaskOf(round, [])).toBe(2);
  expect(longestPictureTaskOf(round, [decoding])).toBe(59);
});

test("a task that nothing explains counts for the pictures, as clearing up after them does", () => {
  const round = roundWith(59, { styleAndLayoutStartedAt: null, scripts: [] });
  expect(longestPictureTaskOf(round, [])).toBe(59);
});

test("a message of the core with what a picture is drawn from counts for the pictures", () => {
  const round = roundWith(63, {
    styleAndLayoutStartedAt: null,
    scripts: [script("Worker.onmessage", 1000, 63)],
  });
  const unpacking: PictureSpan = {
    name: "unpacking the objects to draw",
    startedAt: 1001,
    milliseconds: 59,
    isWaitedFor: false,
  };
  expect(longestPictureTaskOf(round, [])).toBe(0);
  expect(longestPictureTaskOf(round, [unpacking])).toBe(63);
});
