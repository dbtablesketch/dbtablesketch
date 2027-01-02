// A review that is open while somebody else changes the diagram again and again (PR-03.6, PR-03.7), against
// the real binary: it ends on the newest state, on the canvas it began with.
import type { Operation } from "@dbtablesketch/core-protocol";

import { tableCount } from "../e2e/canvas-behavior-pages";
import {
  browserThatHandsOver,
  changeAsSomebodyElse,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  reviewCounts,
  reviewedTable,
  reviewRow,
} from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { openOnlineShop } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ ...browserThatHandsOver, viewport: { width: 1600, height: 1000 } });

const renameEmail = (name: string): Operation => ({
  op: "column.update",
  id: "users.email",
  set: { name },
});
const renameTable = (id: string, name: string): Operation => ({
  op: "table.update",
  id,
  set: { name },
});

test("PR-03.6 PR-03.7 the last of several changes is in the review that stays, and its canvas goes on", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await handOverChanges(page, {
    title: "Longer names",
    operations: [renameEmail("email_address")],
    undoLabel: "Longer names",
  });
  await expectReview(page, "Longer names");
  const canvas = await changeReview(page).locator(".svelte-flow").elementHandle();
  const selectedNode = changeReview(page).locator(".svelte-flow__node.selected");
  await reviewedTable(page, "orders").getByTestId("table-name").click();
  await expect(selectedNode).toHaveAttribute("data-id", "orders");

  for (const changeNumber of [1, 2, 3]) {
    await changeAsSomebodyElse(adminPage, renameEmail(`mail_${changeNumber}`));
    await changeAsSomebodyElse(adminPage, renameTable("categories", `sections_${changeNumber}`));
  }
  await expect(reviewRow(page, "mail_3 renamed to email_address")).toBeVisible();
  await expect(reviewedTable(page, "categories").getByTestId("table-name")).toHaveText(
    "sections_3",
  );
  await expect(reviewedTable(page, "users")).toHaveAttribute("data-change", "changed");
  expect(await canvas!.evaluate((element) => element.isConnected)).toBe(true);
  await expect(selectedNode).toHaveAttribute("data-id", "orders");

  // The editor behind it waits with its lists, and has the newest state once it is on the screen again.
  await changeAsSomebodyElse(adminPage, {
    op: "table.add",
    table: { id: "refunds", name: "refunds", columns: [] },
  });
  const newTable = changeReview(page)
    .getByTestId("table-name")
    .getByText("refunds", { exact: true });
  // It is placed beyond the others, and the review keeps its view: out of it a table is not drawn.
  await expect(async () => {
    await changeReview(page).getByRole("button", { name: "Fit to view" }).click();
    await expect(newTable).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(page.locator("[data-minimap-table]")).toHaveCount(18);
  await expect(page.locator('[data-table-item="categories"]')).toContainText("sections_3");
  await expect(tableCount(page)).toContainText(/(^|\D)18 tables/);
  await adminPage.context().close();
});

test("PR-03.6 a mark goes from the canvas when somebody makes the same change", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await handOverChanges(page, {
    title: "Two names",
    operations: [renameEmail("email_address"), renameTable("coupons", "vouchers")],
    undoLabel: "Two names",
  });
  await expectReview(page, "Two names");
  await expect(reviewedTable(page, "users")).toHaveAttribute("data-change", "changed");
  await expect(reviewedTable(page, "coupons")).toHaveAttribute("data-change", "changed");

  await changeAsSomebodyElse(adminPage, renameEmail("email_address"));
  await expect(reviewCounts(page)).toContainText("1 changed");
  await expect(reviewedTable(page, "users")).not.toHaveAttribute("data-change");
  await expect(reviewedTable(page, "coupons")).toHaveAttribute("data-change", "changed");
  await adminPage.context().close();
});
