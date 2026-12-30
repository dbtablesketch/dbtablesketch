// The names in the presentation bar's line about who shares (RT-09.5).
import { expect, test } from "vitest";

import { drawingSharingMessages } from "./drawing-sharing-messages.ts";

test("RT-09.5 the line names up to three people and counts the rest", () => {
  const { areSharing } = drawingSharingMessages;
  expect(areSharing(["Sara"])).toBe("Sara shares their drawings");
  expect(areSharing(["Sara", "Omar"])).toBe("Sara and Omar share their drawings");
  expect(areSharing(["Sara", "Omar", "Lina"])).toBe("Sara, Omar and Lina share their drawings");
  expect(areSharing(["Sara", "Omar", "Lina", "Bea"])).toBe(
    "Sara, Omar and 2 others share their drawings",
  );
});
