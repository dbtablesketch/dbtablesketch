// Pictures of the Proposals tab in the design preview (PR-02), in both themes, to look at: CI keeps them
// for a day (ci.yml, server-e2e).
import type { Page } from "@playwright/test";

import { applyChanges } from "../e2e/change-review-pages";
import { setUpThroughApi } from "./account-steps";
import { rightPanel } from "./discussion-steps";
import {
  applyQuestion,
  openProposal,
  openProposalsPreview,
  proposalButton,
  proposalListTab,
  reviewOpenedProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.beforeEach(({ request }) => setUpThroughApi(request));

async function takePictures(page: Page, name: string, isWholePage = false): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.evaluate(() => document.fonts.ready);
    await (isWholePage ? page : rightPanel(page)).screenshot({
      path: `test-results/pictures/${name}-${colorScheme}.png`,
    });
  }
}

for (const viewName of [
  "proposals",
  "proposals-empty",
  "proposals-failed",
  "proposals-outdated",
  "proposals-ended",
  "proposals-gone",
]) {
  test(`PR-02.1 pictures of the preview's ${viewName}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProposalsPreview(page, viewName);
    await takePictures(page, viewName);
  });
}

test("PR-02.1 pictures of the closed proposals and of each head", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openProposalsPreview(page);
  await openProposal(page, "Add wishlists");
  await takePictures(page, "proposal-open");
  await proposalButton(page, "Decline").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await takePictures(page, "proposal-decline-dialog", true);
  await page.keyboard.press("Escape");
  await proposalButton(page, "Back").click();
  await proposalListTab(page, "Closed").click();
  await takePictures(page, "proposals-closed");
  for (const [title, name] of [
    ["Keep the price", "proposal-applied"],
    ["Remove the reviews", "proposal-declined"],
    ["Add warehouses", "proposal-expired"],
  ] as const) {
    await openProposal(page, title);
    await takePictures(page, name);
    await proposalButton(page, "Back").click();
  }
});

for (const viewName of ["proposals-without-live", "proposals-without-live-unsaved"]) {
  test(`PR-04.8 pictures of the question before Apply in the preview's ${viewName}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openProposalsPreview(page, viewName);
    await openProposal(page, "Add wishlists");
    await reviewOpenedProposal(page, "Add wishlists");
    await applyChanges(page).click();
    await expect(applyQuestion(page)).toBeVisible();
    await takePictures(page, viewName, true);
  });
}

for (const [screen, viewport] of [
  ["small-window", { width: 1024, height: 768 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`PR-02.1 pictures of the preview's proposals on a ${screen}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openProposalsPreview(page);
    await takePictures(page, `proposals-${screen}`, true);
  });
}
