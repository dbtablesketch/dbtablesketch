import { expect, test } from "vitest";

import type { FoundObject } from "#lib/features/discussions/discussion-object.ts";
import type { PinnedThread } from "#lib/server-api/discussions-client.ts";

import { threadsOnCanvas } from "./threads-on-canvas.ts";

const box = { x: 100, y: 200, width: 240, height: 180 };
const onUsers: PinnedThread = {
  id: "thread",
  anchor: { kind: "table", id: "users" },
  lastAnchorName: "users",
  pin: { x: 20, y: 30 },
  lastSpot: { x: 500, y: 600 },
  status: "resolved",
  startedBy: { id: "raihan", name: "Raihan" },
  answerCount: 2,
  isUnread: true,
};
const pinsWith = (
  thread: PinnedThread,
  found: FoundObject,
  boxOfObject = box as typeof box | null,
) =>
  threadsOnCanvas(
    [thread],
    () => found,
    () => boxOfObject,
  ).map(({ pin }) => pin);
const deleted: FoundObject = { state: "deleted", lastName: null, deletedBy: null };

test("DS-13.2 a pin is at its place on the object, and at its last spot once that is deleted", () => {
  expect(pinsWith(onUsers, { state: "there", name: "users" })).toEqual([{ x: 20, y: 30 }]);
  expect(pinsWith(onUsers, deleted, null)).toEqual([{ x: 500, y: 600 }]);
});

test("DS-13.1 a pin without a box to be on, or while the diagram loads, is not shown", () => {
  expect(pinsWith(onUsers, { state: "there", name: "people" }, null)).toEqual([]);
  expect(pinsWith(onUsers, { state: "unknown" })).toEqual([]);
  const free: PinnedThread = { ...onUsers, anchor: { kind: "diagram" }, lastSpot: null };
  expect(pinsWith(free, { state: "unknown" }, null)).toEqual([{ x: 20, y: 30 }]);
});

test("DS-12.1 what a pin shows comes from the summary", () => {
  expect(
    threadsOnCanvas(
      [onUsers],
      () => ({ state: "there", name: "users" }),
      () => box,
    ),
  ).toEqual([
    {
      threadId: "thread",
      anchor: { kind: "table", id: "users" },
      pin: { x: 20, y: 30 },
      startedBy: { id: "raihan", name: "Raihan" },
      answerCount: 2,
      isUnread: true,
      isResolved: true,
    },
  ]);
});
