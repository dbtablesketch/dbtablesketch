// The static build has no assistant (AI-01.4): no tab, menu item or palette entry, in the editor and the
// design preview. `scripts/bundle-size.ts` and `scripts/design-preview-flag.ts` look at the build's files.
import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { paletteOptions, searchInPalette } from "./switch-diagram-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`AI-01.4 the static build does not mention the assistant (${side})`, async ({ page }) => {
    await openSample(page, side);
    const anyAssistant = page.getByText(/assistant/i);
    const panel = page.getByRole("complementary", { name: "Right panel" });
    await expect(panel.getByRole("tab")).toHaveText([/^Issues/, /^History/]);

    const menuBar = page.getByRole("navigation", { name: "Menu" });
    const aiButton = page.getByRole("banner").getByRole("button", { name: "AI", exact: true });
    for (const menuButton of [menuBar.getByRole("button", { name: "View" }), aiButton]) {
      await menuButton.click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(anyAssistant).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
    }

    await searchInPalette(page, "assistant");
    await expect(paletteOptions(page)).toHaveCount(0);
  });
}
