// The version from before a proposal was applied (VH-07.3) against the real binary: it is one like any
// other in History, and the applied proposal leads to it until it is deleted.
import type { Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { compareWithCurrent, exitCompare } from "../e2e/version-compare-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  deleteVersion,
  expectVersionPage,
  openHistoryTab,
  openVersionPreview,
  versionNames,
} from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import {
  applyReview,
  expectStored,
  openReview,
  proposeWishlists,
  versionBefore,
  wishlistsCard,
} from "./applied-proposal-steps";
import { openOnlineShop } from "./diagram-steps";
import { proposalHead, proposalsTab } from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const versionLink = (page: Page) =>
  proposalHead(page).getByRole("link", { name: "Preview the version before it" });

/** The page is a member with edit who has applied the proposal. */
test.beforeEach(async ({ page, request, server }) => {
  await shareShopWithMember(page, request, "edit");
  await proposeWishlists(request, server.origin);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openReview(page);
  await applyReview(page);
  await expectStored(page, true);
});

test("VH-07.3 the applied proposal links to the version's preview, and says when it was deleted", async ({
  page,
}) => {
  const opening = page.context().waitForEvent("page");
  await versionLink(page).click();
  const versionPage = await opening;
  await expectVersionPage(versionPage, versionBefore);
  // It is the diagram from before: with what the proposal deleted, without what it added.
  await expect(card(versionPage, "coupons")).toHaveCount(1);
  await expect(wishlistsCard(versionPage)).toHaveCount(0);
  await versionPage.close();

  await openHistoryTab(page);
  await expect(versionNames(page)).toHaveText([versionBefore]);
  await deleteVersion(page, versionBefore);
  await expect(versionNames(page)).toHaveCount(0);
  await proposalsTab(page).click();
  await expect(proposalHead(page)).toContainText("The version was deleted.");
  await expect(versionLink(page)).toHaveCount(0);
  await expect(proposalHead(page)).toContainText("Applied");
});

test("VH-07.3 Preview, Compare with current and Restore work on it as on any version", async ({
  page,
}) => {
  await openHistoryTab(page);
  const versionPage = await openVersionPreview(page, versionBefore);
  await expect(card(versionPage, "coupons")).toHaveCount(1);
  await versionPage.close();

  await compareWithCurrent(page, versionBefore);
  await exitCompare(page).click();

  await askToRestoreVersion(page, versionBefore);
  await confirmRestore(page, versionBefore).click();
  await expect(versionNames(page)).toHaveText([`Before restoring ${versionBefore}`, versionBefore]);
  await expectStored(page, false);
  // The view is still at the table that the proposal added.
  await page.getByRole("button", { name: "Fit to view" }).click();
  await expect(card(page, "coupons")).toBeVisible();
});
