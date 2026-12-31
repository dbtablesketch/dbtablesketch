import { expect, test } from "vitest";

import type { FoundObject } from "#lib/features/discussions/discussion-object.ts";
import type { PinnedThread } from "#lib/server-api/discussions-client.ts";

import { SeenSpots } from "./seen-spots.ts";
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
  seenSpots = new SeenSpots(),
) =>
  threadsOnCanvas(
    [thread],
    () => found,
    () => boxOfObject,
    seenSpots,
  ).map(({ pin }) => pin);
const deleted: FoundObject = { state: "deleted", lastName: null, deletedBy: null };

test("DS-13.2 a pin is at its place on the object, and at its last spot once that is deleted", () => {
  expect(pinsWith(onUsers, { state: "there", name: "users" })).toEqual([{ x: 20, y: 30 }]);
  expect(pinsWith(onUsers, deleted, null)).toEqual([{ x: 500, y: 600 }]);
});

test("DS-13.2 a pin stays where it was seen, whatever the server says of it later", () => {
  const seenSpots = new SeenSpots();
  const seen = { x: 120, y: 230 };
  seenSpots.note(onUsers, seen);
  expect(pinsWith({ ...onUsers, lastSpot: null }, deleted, null, seenSpots)).toEqual([seen]);
  expect(pinsWith(onUsers, deleted, null, seenSpots)).toEqual([seen]);
  // The diagram is loaded again, as after a restored version.
  expect(pinsWith(onUsers, { state: "unknown" }, null, seenSpots)).toEqual([seen]);
  // Back on its object it is at its place there.
  const there = { state: "there", name: "users" } as const;
  expect(pinsWith(onUsers, there, box, seenSpots)).toEqual([{ x: 20, y: 30 }]);

  // Somebody put it elsewhere on the table before that was deleted.
  const moved: PinnedThread = { ...onUsers, pin: { x: 1, y: 2 } };
  expect(pinsWith(moved, deleted, null, seenSpots)).toEqual([{ x: 500, y: 600 }]);
  seenSpots.forget(onUsers.id);
  // At a place on a table that is gone it would be anywhere on the canvas.
  expect(pinsWith({ ...onUsers, lastSpot: null }, deleted, null, seenSpots)).toEqual([]);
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
      new SeenSpots(),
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
