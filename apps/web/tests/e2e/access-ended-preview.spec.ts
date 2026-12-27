// The design preview after a save was refused (TM-03.5): `?show=access-lowered` and
// `?show=access-ended`. The server build's tests are in tests/server/access-lowered.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { accessEndedBanner, endedSentences } from "./access-ended-pages";
import { shareButton } from "./manage-access-pages";
import { levelBadge } from "./read-only-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const [state, endedAccess] of [
  ["access-lowered", "lowered"],
  ["access-ended", "gone"],
] as const) {
  test(`TM-03.5 the preview with ?show=${state} says what happened and keeps the changes`, async ({
    page,
  }) => {
    await page.goto(`${basePath}/d/online-shop?show=${state}`);
    const banner = accessEndedBanner(page);
    await expect(banner).toContainText(endedSentences[endedAccess]);
    await expect(page.getByTestId("saved-state")).toHaveText("not saved");
    await expect(page.getByTestId("saved-state")).not.toHaveRole("button");
    await expect(levelBadge(page)).toHaveCount(endedAccess === "lowered" ? 1 : 0);
    await expect(shareButton(page)).toHaveCount(endedAccess === "lowered" ? 1 : 0);
    for (const tool of await page
      .getByRole("toolbar", { name: "Canvas tools" })
      .getByRole("button")
      .all()) {
      await expect(tool).toBeDisabled();
    }
    await banner.getByRole("button", { name: "Export" }).click();
    await expect(page.getByRole("dialog", { name: /Export/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expectNoAxeViolationsInBothThemes(page, `the preview with ?show=${state}`);
  });
}
