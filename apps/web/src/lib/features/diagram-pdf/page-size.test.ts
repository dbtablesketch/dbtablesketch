// The page of the diagram's PDF for each page size (EX-15.4).
import { describe, expect, test } from "vitest";

import { pageLayoutOf } from "./page-size.ts";

describe("pageLayoutOf", () => {
  test("EX-15.4 a page fit to the diagram has its size at 100%", () => {
    expect(pageLayoutOf({ width: 1000, height: 400 }, "fit")).toEqual({
      width: 750,
      height: 300,
      placement: { pageHeight: 300, left: 0, top: 0, scale: 0.75 },
    });
  });

  test("EX-15.4 a diagram larger than 200 inches is made smaller to fit", () => {
    const { width, height } = pageLayoutOf({ width: 50_000, height: 10_000 }, "fit");
    expect(width).toBeCloseTo(14_400);
    expect(height).toBeCloseTo(2880);
  });

  test("EX-15.4 paper stands upright or lies on its side, whichever makes the diagram larger", () => {
    const wide = pageLayoutOf({ width: 2000, height: 1000 }, "a4");
    expect(wide).toMatchObject({ width: 841.89, height: 595.28 });
    const tall = pageLayoutOf({ width: 1000, height: 2000 }, "a3");
    expect(tall).toMatchObject({ width: 841.89, height: 1190.55 });
    const { placement } = wide;
    expect(placement.left).toBeCloseTo(36);
    expect(placement.top).toBeCloseTo((595.28 - 1000 * placement.scale) / 2);
    expect(2000 * placement.scale).toBeCloseTo(841.89 - 72);
  });

  test("EX-15.4 a small diagram is in the middle of the paper at 100%, not enlarged", () => {
    const { width, height, placement } = pageLayoutOf({ width: 360, height: 200 }, "a3");
    // Upright when it fits both ways.
    expect({ width, height }).toEqual({ width: 841.89, height: 1190.55 });
    expect(placement.scale).toBe(0.75);
    expect(placement.left).toBeCloseTo((841.89 - 270) / 2);
    expect(placement.top).toBeCloseTo((1190.55 - 150) / 2);
  });
});
