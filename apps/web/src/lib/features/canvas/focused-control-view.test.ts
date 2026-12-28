import { describe, expect, test } from "vitest";

import { distanceIntoView } from "./focused-control-view.ts";

const view = { x: 100, y: 50, w: 800, h: 600 };
const margin = 60;

describe("the distance that brings a focused control into view (#1097)", () => {
  test("TH-04.1 a control in view moves nothing, also close to an edge", () => {
    expect(distanceIntoView({ x: 400, y: 300, w: 28, h: 28 }, view, margin)).toEqual({
      x: 0,
      y: 0,
    });
    expect(distanceIntoView({ x: 872, y: 50, w: 28, h: 28 }, view, margin)).toEqual({ x: 0, y: 0 });
  });

  test("TH-04.1 a control past an edge moves the view until it is inside with the margin", () => {
    expect(distanceIntoView({ x: 920, y: 300, w: 28, h: 28 }, view, margin)).toEqual({
      x: 108,
      y: 0,
    });
    expect(distanceIntoView({ x: 40, y: 300, w: 28, h: 28 }, view, margin)).toEqual({
      x: -120,
      y: 0,
    });
    expect(distanceIntoView({ x: 400, y: 700, w: 28, h: 28 }, view, margin)).toEqual({
      x: 0,
      y: 138,
    });
    expect(distanceIntoView({ x: 400, y: 10, w: 28, h: 28 }, view, margin)).toEqual({
      x: 0,
      y: -100,
    });
  });

  test("TH-04.1 a control cut by an edge, or past a corner, comes wholly into view", () => {
    expect(distanceIntoView({ x: 890, y: 640, w: 28, h: 28 }, view, margin)).toEqual({
      x: 78,
      y: 78,
    });
  });

  test("TH-04.1 a control longer than the view stops at its nearer edge", () => {
    expect(distanceIntoView({ x: 700, y: 300, w: 1000, h: 34 }, view, margin).x).toBe(540);
    expect(distanceIntoView({ x: -700, y: 300, w: 1000, h: 34 }, view, margin).x).toBe(-540);
    // Its start is in view, with less than the margin before it.
    expect(distanceIntoView({ x: 120, y: 300, w: 1000, h: 34 }, view, margin).x).toBe(0);
    // It fills the view.
    expect(distanceIntoView({ x: 0, y: 300, w: 1000, h: 34 }, view, margin).x).toBe(0);
  });
});
