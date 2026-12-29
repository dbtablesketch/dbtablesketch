import { existsSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "bun:test";

import {
  glowColors,
  nextGlowColor,
  serverSlides,
  showcaseSlides,
  slideOffset,
} from "./showcase-slides";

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

test("a glow color is one of the soft ones and never the one before it", () => {
  for (const previousColor of [null, ...glowColors]) {
    for (const random of [0, 0.25, 0.5, 0.75, 0.999]) {
      const color = nextGlowColor(previousColor, random);
      expect(glowColors.some((glowColor) => glowColor === color)).toBe(true);
      expect(color).not.toBe(previousColor);
    }
  }
});
