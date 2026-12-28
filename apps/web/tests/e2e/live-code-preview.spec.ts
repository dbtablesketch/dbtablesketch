// The design preview's states of live Code mode (RT-06.2): `?show=code-errors` and
// `?show=unplaced-code`. The server build's tests are in tests/server/live-code.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const open = (page: Page, state: string) => page.goto(`${basePath}/d/online-shop?show=${state}`);

test("RT-06.2 the preview's save status asks to fix the errors in the code", async ({ page }) => {
  await open(page, "code-errors");
  await expect(page.getByTestId("saved-state")).toHaveText(
    "Fix the errors in the code to save it.",
  );
});

for (const width of [1600, 360]) {
  test.describe(`at a width of ${width}`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("RT-06.2 the preview shows code that has no place any more", async ({ page }) => {
      await open(page, "unplaced-code");
      const dialog = page.getByRole("dialog", { name: "Some of your code has no place any more" });
      await expect(dialog.getByRole("region", { name: "Your code" })).toContainText(
        "status order_status",
      );
      const box = await dialog.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await expect(dialog.getByRole("button", { name: "Copy text" })).toBeVisible();
      await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=unplaced-code");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });
  });
}
