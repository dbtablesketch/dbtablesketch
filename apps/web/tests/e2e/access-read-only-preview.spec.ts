// The design preview for somebody who may not change the diagram (TM-03.4): `?show=view-only` and
// `?show=can-comment`. The server build runs the same steps in tests/server/access-read-only.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { shareButton } from "./manage-access-pages";
import {
  expectCanvasCannotBeEdited,
  expectCodeCannotBeTyped,
  expectFileMenuOnlyReads,
  expectHistoryOnlyReads,
  expectLevelBadge,
} from "./read-only-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "./shared-view-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

for (const [state, words] of [
  ["view-only", "View only"],
  ["can-comment", "Can comment"],
] as const) {
  test(`TM-03.4 the preview with ?show=${state} is looked at, not changed`, async ({ page }) => {
    await page.goto(`${basePath}/d/online-shop?show=${state}`);
    await expectLevelBadge(page, words);
    await expect(page.getByTestId("saved-state")).not.toHaveRole("button");
    await expectCanvasCannotBeEdited(page);
    await expectFileMenuOnlyReads(page);
    await expectHistoryOnlyReads(page, "First draft");
    await expectCodeCannotBeTyped(page);
    await shareButton(page).click();
    await expect(page.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Manage access" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    // It fades out, and is outside the page's landmarks until it has gone.
    await expect(page.locator("[data-bits-floating-content-wrapper]")).toHaveCount(0);
    await expectNoAxeViolationsInBothThemes(page, `the preview with ?show=${state}`);
  });
}
