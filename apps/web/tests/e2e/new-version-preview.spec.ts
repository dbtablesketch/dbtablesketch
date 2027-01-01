// The design preview with the message that a new version of the app is ready (PG-18.4),
// `?show=new-version`. What is behind it is in tests/offline/new-version.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

for (const viewport of [
  { width: 1600, height: 1000 },
  { width: 360, height: 700 },
]) {
  test.describe(`at a width of ${viewport.width}`, () => {
    test.use({ viewport });

    test("PG-18.4 the preview says that a new version is ready, but not while presenting", async ({
      page,
    }) => {
      await page.goto(`${basePath}/d/online-shop?show=new-version`);
      const message = page
        .locator("[data-sonner-toast]")
        .filter({ hasText: "A new version is ready." });
      await expect(message).toBeVisible();
      await expect(message.getByRole("button", { name: "Reload" })).toBeVisible();
      const box = (await message.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=new-version");

      if (viewport.width > 1000) {
        await page.getByRole("button", { name: "Present", exact: true }).click();
        await expect(message).toHaveCount(0);
        await page.keyboard.press("Escape");
        await expect(message).toBeVisible();
      }
    });
  });
}
