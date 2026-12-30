// The static build has nobody to follow (RT-08.6) or to draw for (RT-09.1): no avatars, no frame, nothing in the command palette and
// no number of followers while presenting, in the editor and the design preview.
import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { paletteOptions, searchInPalette } from "./switch-diagram-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`RT-08.6 RT-09.1 the static build has no following and no sharing of drawings (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await expect(page.getByRole("group", { name: "People here" })).toHaveCount(0);
    await searchInPalette(page, "Follow");
    await expect(paletteOptions(page).filter({ hasText: /^Follow/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Present", exact: true }).click();
    await expect(page.getByRole("toolbar", { name: "Presentation tools" })).toBeVisible();
    await expect(page.locator("[data-following-frame], [data-followers]")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Share my drawings" })).toHaveCount(0);
  });
}
