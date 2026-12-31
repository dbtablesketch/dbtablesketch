import { describe, expect, test } from "vitest";

import type { DiscussionAnchor } from "#lib/server-api/discussions-client.ts";

import {
  boxOfPin,
  bubbleWidth,
  connectableAt,
  hasRoomForThread,
  newPinAt,
  newPinOnNote,
  newPinOnObject,
  pinHeight,
  pinsInView,
  pinWidth,
  placeBubble,
  placeOfPin,
  placePins,
  spotOfPin,
  type Box,
  type CanvasThread,
  type ConnectableObject,
} from "./pin-places.ts";

const users: ConnectableObject = {
  kind: "table",
  id: "users",
  box: { x: 100, y: 200, width: 240, height: 180 },
};
const people: ConnectableObject = {
  kind: "group",
  id: "people",
  box: { x: 60, y: 140, width: 600, height: 400 },
};

function threadWith(threadId: string, anchor: DiscussionAnchor, x: number, y: number) {
  return {
    threadId,
    anchor,
    pin: { x, y },
    startedBy: { id: "raihan", name: "Raihan" },
    answerCount: 0,
    isUnread: false,
    isResolved: false,
  } satisfies CanvasThread;
}

function areMeeting(first: Box, second: Box): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

describe("the spot of a pin", () => {
  test("a free pin is where it was put", () => {
    expect(spotOfPin({ x: -40, y: 900 }, null)).toEqual({ x: -40, y: 900 });
  });

  test.each([users, people])("a pin on a $kind is counted from its corner", ({ box }) => {
    expect(spotOfPin({ x: 30, y: 50 }, box)).toEqual({ x: box.x + 30, y: box.y + 50 });
    const moved = { ...box, x: box.x + 500, y: box.y - 90 };
    expect(spotOfPin({ x: 30, y: 50 }, moved)).toEqual({ x: moved.x + 30, y: moved.y + 50 });
  });

  test.each([users, people])("on a smaller $kind it is at the nearest edge", ({ box }) => {
    const smaller = { ...box, width: 100, height: 36 };
    expect(spotOfPin({ x: 30, y: 120 }, smaller)).toEqual({ x: box.x + 30, y: box.y + 36 });
    expect(spotOfPin({ x: 220, y: 120 }, smaller)).toEqual({ x: box.x + 100, y: box.y + 36 });
    expect(spotOfPin({ x: 220, y: 120 }, box)).toEqual({
      x: box.x + Math.min(220, box.width),
      y: box.y + 120,
    });
  });

  test("the stored place of a spot leads back to it", () => {
    const spot = { x: 130, y: 260 };
    expect(placeOfPin(spot, null)).toEqual(spot);
    expect(placeOfPin(spot, users.box)).toEqual({ x: 30, y: 60 });
    expect(spotOfPin(placeOfPin(spot, people.box), people.box)).toEqual(spot);
  });
});

describe("what a pin is connected to", () => {
  const objects = [users, people];

  test("a table before the group around it", () => {
    expect(connectableAt({ x: 130, y: 260 }, objects)).toBe(users);
  });

  test("the group beside the table, and nothing on the empty canvas", () => {
    expect(connectableAt({ x: 500, y: 260 }, objects)).toBe(people);
    expect(connectableAt({ x: 900, y: 260 }, objects)).toBeNull();
  });

  test("the topmost of two tables", () => {
    const orders: ConnectableObject = { ...users, id: "orders" };
    expect(connectableAt({ x: 130, y: 260 }, [users, orders, people])).toBe(orders);
  });
});

describe("the pins on the canvas", () => {
  const boxOf = (anchor: DiscussionAnchor) =>
    [users, people].find(({ id }) => anchor.kind !== "diagram" && anchor.id === id)?.box ?? null;

  test("each kind has its spot, and those at one spot are one", () => {
    const free = threadWith("free", { kind: "diagram" }, 130, 260);
    const onTable = threadWith("on-table", { kind: "table", id: "users" }, 30, 60);
    const onGroup = threadWith("on-group", { kind: "group", id: "people" }, 10, 10);
    const onDeleted = threadWith("on-deleted", { kind: "table", id: "gone" }, 5, 6);
    expect(placePins([free, onTable, onGroup, onDeleted], boxOf)).toEqual([
      { x: 130, y: 260, threads: [free, onTable] },
      { x: 70, y: 150, threads: [onGroup] },
      { x: 5, y: 6, threads: [onDeleted] },
    ]);
  });

  test("a pin has the same size on the screen at every zoom", () => {
    for (const zoom of [0.1, 0.25, 0.5, 1, 2]) {
      const box = boxOfPin({ x: 40, y: 80 }, zoom);
      expect(box.width * zoom).toBeCloseTo(pinWidth);
      expect(box.height * zoom).toBeCloseTo(pinHeight);
      expect(box.x + box.width / 2).toBeCloseTo(40);
      expect(box.y + box.height).toBeCloseTo(80);
    }
  });

  test("only pins with a part in the view are drawn", () => {
    const pins = placePins(
      [
        threadWith("inside", { kind: "diagram" }, 50, 50),
        threadWith("at-the-edge", { kind: "diagram" }, 110, 50),
        threadWith("outside", { kind: "diagram" }, 130, 50),
      ],
      boxOf,
    );
    const shown = pinsInView(pins, { x: 0, y: 0, width: 100, height: 100 }, 1);
    expect(shown.map(({ threads }) => threads[0].threadId)).toEqual(["inside", "at-the-edge"]);
  });
});

describe("the bubble", () => {
  const pinAt = (x: number, y: number): Box => ({ x, y, width: pinWidth, height: pinHeight });

  test("is right of its pin, else left of it", () => {
    const canvas = { width: 1200, height: 800 };
    expect(placeBubble(pinAt(100, 100), canvas, 300)).toMatchObject({ x: 136, y: 100 });
    const atTheRight = placeBubble(pinAt(1000, 100), canvas, 300);
    expect(atTheRight.x + bubbleWidth).toBe(992);
  });

  test("is above or below where neither side has room", () => {
    const canvas = { width: 500, height: 700 };
    expect(placeBubble(pinAt(230, 100), canvas, 300)).toMatchObject({ y: 142 });
    expect(placeBubble(pinAt(230, 600), canvas, 300)).toMatchObject({ y: 292 });
  });

  test("is whole inside the canvas and never over a pin", () => {
    for (const canvas of [
      { width: 1200, height: 800 },
      { width: 700, height: 300 },
      { width: 500, height: 640 },
      { width: 380, height: 640 },
    ]) {
      expect(hasRoomForThread(canvas)).toBe(true);
      for (let x = -pinWidth; x <= canvas.width; x += 20) {
        for (let y = -pinHeight; y <= canvas.height; y += 20) {
          for (const wantedHeight of [120, 1000]) {
            const { mostHeight, ...place } = placeBubble(pinAt(x, y), canvas, wantedHeight);
            const height = Math.min(wantedHeight, mostHeight);
            const box = { ...place, width: bubbleWidth, height };
            const where = `pin at ${x}, ${y} on ${canvas.width} by ${canvas.height}`;
            expect(mostHeight, where).toBeGreaterThanOrEqual(240);
            expect(box.x, where).toBeGreaterThanOrEqual(8);
            expect(box.y, where).toBeGreaterThanOrEqual(8);
            expect(box.x + box.width, where).toBeLessThanOrEqual(canvas.width - 8);
            expect(box.y + box.height, where).toBeLessThanOrEqual(canvas.height - 8);
            expect(areMeeting(box, pinAt(x, y)), where).toBe(false);
          }
        }
      }
    }
  });

  test("has no room for a thread on a narrow or low canvas", () => {
    expect(hasRoomForThread({ width: 320, height: 900 })).toBe(false);
    expect(hasRoomForThread({ width: 390, height: 500 })).toBe(false);
    expect(hasRoomForThread({ width: 900, height: 200 })).toBe(false);
  });
});

describe("a new pin", () => {
  const free = { kind: "diagram" } as const;
  const noteInGroup: Box = { x: 400, y: 300, width: 100, height: 80 };

  test("DS-11.2 it is connected to a table before the group around it, and free elsewhere", () => {
    const pinAt = (x: number, y: number) => newPinAt({ x, y }, [users, people], []);
    expect(pinAt(130, 250)).toEqual({
      anchor: { kind: "table", id: "users" },
      pin: { x: 30, y: 50 },
    });
    expect(pinAt(70, 160)).toEqual({
      anchor: { kind: "group", id: "people" },
      pin: { x: 10, y: 20 },
    });
    expect(pinAt(-5, 7)).toEqual({ anchor: free, pin: { x: -5, y: 7 } });
  });

  test("DS-11.2 on a sticky note it is free, also in a group", () => {
    const spot = { x: 420, y: 320 };
    expect(newPinAt(spot, [users, people], [noteInGroup])).toEqual({ anchor: free, pin: spot });
  });

  test("DS-11.5 by keyboard it is on the name of the selected object, and free on a note", () => {
    expect(newPinOnObject(people)).toEqual({
      anchor: { kind: "group", id: "people" },
      pin: { x: 300, y: 16 },
    });
    expect(newPinOnNote(noteInGroup)).toEqual({ anchor: free, pin: { x: 450, y: 316 } });
  });
});
