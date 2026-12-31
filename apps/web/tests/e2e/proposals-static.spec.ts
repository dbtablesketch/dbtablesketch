// The static build has no proposals (D30): no tab, menu item or palette entry, in the editor and the
// design preview, also where the address asks for one. `scripts/bundle-size.ts` and
// `scripts/design-preview-flag.ts` look at the build's files.
import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";
import { saveInBrowser } from "./diagram-files";
import { paletteOptions, searchInPalette } from "./switch-diagram-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const side of sides) {
  test(`PR-02.5 the static build does not mention proposals (${side})`, async ({ page }) => {
    await openSample(page, side);
    if (side === "real") {
      // Only what is saved is still there after the address was changed.
      await saveInBrowser(page);
    }
    const address = new URL(page.url());
    address.searchParams.set("proposal", "01a2291d-7571-7137-9195-a41b879f8eca");
    await page.goto(address.href);
    const panel = page.getByRole("complementary", { name: "Right panel" });
    await expect(panel.getByRole("tab")).toHaveText([/^Issues/, /^History/]);

    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "View" })
      .click();
    await expect(page.getByRole("menu")).toBeVisible();
    await expect(page.getByText(/proposal/i)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await searchInPalette(page, "proposal");
    await expect(paletteOptions(page)).toHaveCount(0);
  });
}
