import { expect, test } from "vitest";

import { longestSidesFor, shareImageScale } from "./share-image-scale.ts";

test("SH-04.2 the image has the Standard scale until its longer side would pass the limit", () => {
  expect(shareImageScale({ width: 1000, height: 800 }, 4096)).toBe(1.25);
  for (const size of [
    { width: 9001, height: 700 },
    { width: 333, height: 17_640 },
    { width: 123_457, height: 98_765 },
  ]) {
    const scale = shareImageScale(size, 4096);
    const longerSide = Math.ceil(Math.max(size.width, size.height) * scale);
    expect(longerSide).toBeLessThanOrEqual(4096);
    expect(longerSide).toBeGreaterThan(4090);
  }
});

test("PF-04.1 a size that was too much for the last image is not drawn again for the same diagram", () => {
  const drawing = { fullSize: { width: 9000, height: 17_640 }, objectCount: 2000 };
  expect(longestSidesFor(drawing, null)).toEqual([4096, 2896, 2048]);
  const lastImage = { ...drawing, longestSide: 2896 };
  expect(longestSidesFor(drawing, lastImage)).toEqual([2896, 2048]);
  expect(longestSidesFor({ ...drawing, objectCount: 2001 }, lastImage)).toEqual([2896, 2048]);
  // It may fit again.
  expect(longestSidesFor({ ...drawing, objectCount: 1999 }, lastImage)).toHaveLength(3);
  const smallerSize = { width: 9000, height: 17_000 };
  expect(longestSidesFor({ ...drawing, fullSize: smallerSize }, lastImage)).toHaveLength(3);
});
