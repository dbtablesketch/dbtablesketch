import { expect, test } from "bun:test";

import { teamDemoFrames } from "./team-demo-frames";

test("the team demo ends with both people's changes, the picture shown before it plays", () => {
  const lastFrame = teamDemoFrames.at(-1)!;
  expect(lastFrame).toMatchObject({
    isCustomersSelected: true,
    isInvoicesSelected: true,
    hasNameColumn: true,
    hasTotalColumn: true,
    changedColumn: null,
  });
});

test("in the team demo one person adds a column while the other still drags a table", () => {
  const nameFrameIndex = teamDemoFrames.findIndex((frame) => frame.hasNameColumn);
  const lastLeft = teamDemoFrames.at(-1)!.invoicesPlace.left;
  const leftThen = teamDemoFrames[nameFrameIndex]!.invoicesPlace.left;
  expect(leftThen).toBeGreaterThan(teamDemoFrames[0]!.invoicesPlace.left);
  expect(leftThen).toBeLessThan(lastLeft);
});
