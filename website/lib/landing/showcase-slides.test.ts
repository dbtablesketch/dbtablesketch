import { existsSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "bun:test";

import { serverSlides, showcaseSlides, slideOffset } from "./showcase-slides";

const screenshotFolder = join(import.meta.dir, "..", "..", "public", "landing");

test("every showcase slide has a light and a dark screenshot", () => {
  for (const slide of [...showcaseSlides, ...serverSlides]) {
    for (const theme of ["light", "dark"]) {
      expect(existsSync(join(screenshotFolder, `${slide.id}-${theme}.webp`))).toBe(true);
    }
  }
});

test("a slide's offset goes the short way round", () => {
  expect([0, 1, 2, 3, 4, 5].map((slideIndex) => slideOffset(slideIndex, 0, 6))).toEqual([
    0, 1, 2, 3, -2, -1,
  ]);
  expect(slideOffset(0, 5, 6)).toBe(1);
});
