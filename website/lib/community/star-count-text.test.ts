import { expect, test } from "bun:test";

import { starCountText } from "./star-count-text";

test("the header shows the stars only when there is more than one", () => {
  expect(starCountText(null)).toBeNull();
  expect(starCountText(0)).toBeNull();
  expect(starCountText(1)).toBeNull();
  expect(starCountText(2)).toBe("2");
});

test("large star counts are shortened", () => {
  expect(starCountText(999)).toBe("999");
  expect(starCountText(1234)).toBe("1.2k");
  expect(starCountText(15_000)).toBe("15k");
});
