import { expect, test } from "bun:test";

import { presentationFrames } from "./presentation-demo-frames";

test("the presentation demo starts on a clean diagram and ends with every drawing on it", () => {
  const drawings = { boxShare: 0, arrowShare: 0, textShare: 0, highlightShare: 0 };
  expect(presentationFrames[0]).toMatchObject(drawings);
  expect(presentationFrames.at(-1)).toMatchObject({
    boxShare: 1,
    arrowShare: 1,
    textShare: 1,
    highlightShare: 1,
  });
});

test("only the laser leaves a trail, and it leaves nothing behind", () => {
  expect(presentationFrames.some((frame) => frame.laserTrail.length > 0)).toBe(true);
  for (const frame of presentationFrames.filter(({ tool }) => tool !== "laser")) {
    expect(frame.laserTrail).toEqual([]);
  }
});
