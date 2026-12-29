import { existsSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "bun:test";

import { aiSteps } from "./ai-steps";

test("every AI step with a screenshot has it in light and dark", () => {
  const screenshotFolder = join(import.meta.dir, "..", "..", "public", "landing");
  for (const { screenshot } of aiSteps) {
    for (const theme of screenshot === null ? [] : ["light", "dark"]) {
      expect(existsSync(join(screenshotFolder, `${screenshot}-${theme}.webp`))).toBe(true);
    }
  }
});
