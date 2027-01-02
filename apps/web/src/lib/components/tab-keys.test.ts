import { expect, test } from "vitest";

import { tabIndexAfterKey } from "./tab-keys.ts";

test("NV-04.1 the arrow keys go around all tabs, Home and End to the ends", () => {
  expect(tabIndexAfterKey("ArrowRight", 0, 3)).toBe(1);
  expect(tabIndexAfterKey("ArrowRight", 2, 3)).toBe(0);
  expect(tabIndexAfterKey("ArrowLeft", 0, 3)).toBe(2);
  expect(tabIndexAfterKey("Home", 2, 3)).toBe(0);
  expect(tabIndexAfterKey("End", 0, 3)).toBe(2);
});

test("NV-04.1 other keys are left alone", () => {
  expect(tabIndexAfterKey("Enter", 1, 3)).toBeNull();
  expect(tabIndexAfterKey("ArrowDown", 1, 3)).toBeNull();
});
