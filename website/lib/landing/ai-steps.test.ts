import { existsSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "bun:test";

import { aiPhoneFrameRatio, aiScreenshotSize, aiSteps } from "./ai-steps";

test("every AI step with a screenshot has it in light and dark", () => {
  const screenshotFolder = join(import.meta.dir, "..", "..", "public", "landing");
  for (const { screenshot } of aiSteps) {
    for (const theme of screenshot === null ? [] : ["light", "dark"]) {
      expect(existsSync(join(screenshotFolder, `${screenshot}-${theme}.webp`))).toBe(true);
    }
  }
});

test("every phone crop lies inside its screenshot", () => {
  for (const step of aiSteps) {
    expect(step.phoneCrop === null).toBe(step.screenshot === null);
    if (step.phoneCrop !== null) {
      const { left, top, width } = step.phoneCrop;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + width).toBeLessThanOrEqual(aiScreenshotSize.width);
      expect(top).toBeGreaterThanOrEqual(0);
      expect(top + width / aiPhoneFrameRatio).toBeLessThanOrEqual(aiScreenshotSize.height);
    }
  }
});
