import { expect, test } from "vitest";

import { areaWherePinsPart, gatherPins } from "./gathered-pins.ts";
import {
  boxOfPin,
  pinHeight,
  pinWidth,
  placePins,
  type CanvasThread,
  type Place,
} from "./pin-places.ts";

const canvas = { width: 1200, height: 800 };
const mostZoom = 2;

const threadAt = (threadId: string, x: number, y: number): CanvasThread => ({
  threadId,
  anchor: { kind: "diagram" },
  pin: { x, y },
  startedBy: { id: "raihan", name: "Raihan" },
  answerCount: 0,
  isUnread: false,
  isResolved: false,
});
const pinsOf = (threads: CanvasThread[]) => placePins(threads, () => null);
const idsAt = (threads: CanvasThread[], zoom: number) =>
  gatherPins(pinsOf(threads), zoom).map((pin) => pin.threads.map(({ threadId }) => threadId));

test("DS-13.4 pins that would cover each other are one, at the spot of the first", () => {
  const threads = [threadAt("a", 100, 100), threadAt("b", 140, 100), threadAt("c", 400, 100)];
  expect(idsAt(threads, 1)).toEqual([["a"], ["b"], ["c"]]);
  expect(idsAt(threads, 0.5)).toEqual([["a", "b"], ["c"]]);
  expect(gatherPins(pinsOf(threads), 0.5)[0]).toMatchObject({ x: 100, y: 100 });
  expect(idsAt(threads, 0.08)).toEqual([["a", "b", "c"]]);
});

test("DS-13.4 pins side by side and one over the other are not gathered", () => {
  const beside = [threadAt("a", 0, 0), threadAt("b", pinWidth, 0), threadAt("c", 0, pinHeight)];
  expect(idsAt(beside, 1)).toEqual([["a"], ["b"], ["c"]]);
  expect(idsAt([threadAt("a", 0, 0), threadAt("b", -pinWidth + 1, 5)], 1)).toEqual([["a", "b"]]);
});

test("DS-13.4 no two of 500 pins cover each other at any zoom, and no thread is lost", () => {
  const threads = Array.from({ length: 500 }, (_, number) =>
    threadAt(`${number}`, (number * 7919) % 6000, (number * 104_729) % 4000),
  );
  for (const zoom of [0.1, 0.35, 1, 2]) {
    const pins = gatherPins(pinsOf(threads), zoom);
    expect(pins.flatMap((pin) => pin.threads)).toHaveLength(threads.length);
    const boxes = pins.map((pin) => boxOfPin(pin, zoom));
    const covering = boxes.filter((box, position) =>
      boxes
        .slice(position + 1)
        .some(
          (other) =>
            Math.abs(box.x - other.x) < box.width * 0.999 &&
            Math.abs(box.y - other.y) < box.height * 0.999,
        ),
    );
    expect(covering, `at ${zoom}`).toEqual([]);
  }
});

test("DS-13.4 the area that a click shows parts the pins and has them all in it", () => {
  const spots: Place[] = [
    { x: 100, y: 100 },
    { x: 130, y: 110 },
    { x: 100, y: 150 },
  ];
  const area = areaWherePinsPart(spots, canvas, mostZoom)!;
  const zoom = canvas.width / area.width;
  expect(canvas.height / area.height).toBeCloseTo(zoom);
  expect(zoom).toBeLessThanOrEqual(mostZoom);
  const threads = spots.map(({ x, y }, position) => threadAt(`${position}`, x, y));
  expect(idsAt(threads, zoom)).toHaveLength(spots.length);
  for (const { x, y } of spots) {
    expect(x).toBeGreaterThan(area.x);
    expect(x).toBeLessThan(area.x + area.width);
    expect(y).toBeGreaterThan(area.y);
    expect(y).toBeLessThan(area.y + area.height);
  }
});

test("DS-13.4 pins that no zoom parts are listed, and those beside them still part", () => {
  const spot = { x: 100, y: 100 };
  expect(areaWherePinsPart([spot, spot], canvas, mostZoom)).toBeNull();
  expect(areaWherePinsPart([spot, { x: 105, y: 104 }], canvas, mostZoom)).toBeNull();
  const area = areaWherePinsPart([spot, spot, { x: 140, y: 100 }], canvas, mostZoom)!;
  const threads = [threadAt("a", 100, 100), threadAt("b", 100, 100), threadAt("c", 140, 100)];
  expect(idsAt(threads, canvas.width / area.width)).toEqual([["a", "b"], ["c"]]);
});
