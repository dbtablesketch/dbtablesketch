// The design preview without a network and after it (RT-04.5, RT-04.6, RT-04.8): `?show=offline`,
// `?show=refused-changes`, `?show=changed-while-away` and `?show=app-updated`. The server build's tests
// are in tests/server/live-offline.spec.ts and live-restart.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

const open = (page: Page, state: string) => page.goto(`${basePath}/d/online-shop?show=${state}`);

/** Everything of the dialog is inside the window, and none of it is wider than the dialog. */
async function expectFitsOnScreen(page: Page, name: string): Promise<void> {
  const dialog = page.getByRole("dialog", { name });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const width = page.viewportSize()!.width;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
}

test("RT-04.5 the preview's save status counts the changes that wait", async ({ page }) => {
  await open(page, "offline");
  await expect(page.getByTestId("saved-state")).toHaveText("Offline. 3 changes are waiting.");
});

for (const viewport of [
  { width: 1600, height: 1000 },
  { width: 360, height: 700 },
]) {
  test.describe(`at a width of ${viewport.width}`, () => {
    test.use({ viewport });

    test("RT-04.5 the preview lists what was refused, with its reason and the text", async ({
      page,
    }) => {
      const name = "Some of your changes met somebody else's";
      await open(page, "refused-changes");
      await expectFitsOnScreen(page, name);
      const dialog = page.getByRole("dialog", { name });
      await expect(dialog.getByRole("listitem")).toHaveCount(2);
      await expect(dialog.getByRole("listitem").first()).toContainText(
        "was not applied: Omar deleted the table users.",
      );
      await expect(dialog.getByRole("listitem").first()).toContainText("You wrote: Every address");
      await expect(dialog.getByRole("button", { name: "Copy text" })).toBeVisible();
      await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=refused-changes");
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });

    test("RT-04.6 the preview asks what to do after more than a day away", async ({ page }) => {
      const name = "This diagram changed while you were away.";
      await open(page, "changed-while-away");
      await expectFitsOnScreen(page, name);
      const dialog = page.getByRole("dialog", { name });
      await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=changed-while-away");
      const saveAsCopy = dialog.getByRole("button", { name: "Save as a copy" });
      await expect(dialog.getByRole("button", { name: "Reload" })).toBeVisible();
      await saveAsCopy.focus();
      await page.keyboard.press("Enter");
      await expect(dialog).toHaveCount(0);
    });
  });
}

test("RT-04.8 the preview says that the app was updated", async ({ page }) => {
  await open(page, "app-updated");
  const banner = page.getByRole("complementary", { name: "Update" });
  await expect(banner).toContainText("DBTableSketch was updated.");
  await expect(banner.getByRole("button", { name: "Reload" })).toBeVisible();
  await expectNoAxeViolationsInBothThemes(page, "the preview with ?show=app-updated");
});
