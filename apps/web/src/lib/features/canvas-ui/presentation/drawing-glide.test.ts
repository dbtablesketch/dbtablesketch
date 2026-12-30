// How what others draw gets from one place to the next (RT-09.2, D8 of the plan).
import { describe, expect, test } from "vitest";

import { glideMilliseconds, glidingLaserTrail, glidingStroke } from "./drawing-glide.ts";
import type { DrawingStroke } from "./presentation-drawing.svelte.ts";

const stroke: DrawingStroke = {
  id: "first",
  tool: "pen",
  color: "red",
  width: 4,
  points: [0, 10, 20, 30].map((x) => ({ x, y: 0 })),
};
const placesOf = ({ points }: DrawingStroke) => points.map(({ x }) => x);

describe("a stroke", () => {
  test("RT-09.2 grows through its new points", () => {
    const glide = { kind: "grow", startedAt: 1000, fromIndex: 1 } as const;
    expect(placesOf(glidingStroke(stroke, glide, 1000))).toEqual([0, 10]);
    expect(placesOf(glidingStroke(stroke, glide, 1000 + glideMilliseconds / 4))).toEqual([
      0, 10, 15,
    ]);
    expect(placesOf(glidingStroke(stroke, glide, 1000 + glideMilliseconds / 2))).toEqual([
      0, 10, 20,
    ]);
    expect(glidingStroke(stroke, glide, 1000 + glideMilliseconds)).toBe(stroke);
  });

  test("RT-09.2 goes with all its points when it is moved", () => {
    const fromPoints = stroke.points.map(({ x }) => ({ x: x - 100, y: 0 }));
    const glide = { kind: "shift", startedAt: 0, fromPoints } as const;
    expect(placesOf(glidingStroke(stroke, glide, glideMilliseconds / 2))).toEqual([
      -50, -40, -30, -20,
    ]);
  });
});

describe("a laser", () => {
  const places = (now: number, times: number[]) =>
    glidingLaserTrail(
      times.map((time, index) => ({ x: index * 10, y: 0, time })),
      now,
    ).map(({ x }) => x);

  test("RT-09.2 goes to each place from when it came", () => {
    expect(places(100, [0, 100])).toEqual([0]);
    expect(places(150, [0, 100])).toEqual([0, 5]);
    expect(places(200, [0, 100])).toEqual([0, 10]);
  });

  test("goes from where it rested, and not faster at once when two places come together", () => {
    expect(places(500, [0, 500])).toEqual([0]);
    expect(places(550, [0, 500])).toEqual([0, 5]);
    expect(places(190, [0, 100, 150])).toEqual([0, 9]);
    expect(places(225, [0, 100, 150])).toEqual([0, 10, 15]);
  });
});
