// A proposal on the canvas (PR-03, PR-05.2, PR-05.3, PR-07.4) against the real binary: a program sends it
// with a token, and the page is a member of the shop's team. `request` is the team's owner, for whom the
// program acts. The design preview takes the same steps where it has them.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Locator, Page } from "@playwright/test";

import { previewChanges } from "../../src/lib/features/design-preview/preview-change-operations";
import { card, clickHeader } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  hideUnchanged,
  nextReviewStep,
  reviewCounts,
  reviewedTable,
  reviewNotice,
  reviewRefusal,
  reviewRow,
  reviewStep,
  showLayoutChanges,
} from "../e2e/change-review-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import { openOnlineShop, storedDiagram } from "./diagram-steps";
import { followLiveConnection, openShopForAdmin } from "./live-steps";
import {
  makeProposingToken,
  openProposal,
  openProposalsPreview,
  openProposalsTab,
  proposalHead,
  proposalListTab,
  reviewOpenedProposal,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const diagramHasChanged =
  "The diagram has changed. This is the proposal on the diagram as it is now.";
const varchar = (length: number) => ({ name: "varchar", params: [length], array_dims: 0 });

/** What stands above the list of changes. */
const reviewHead = (page: Page): Locator => changeReview(page).locator("[data-proposal-head]");
const headButton = (page: Page, name: string): Locator =>
  reviewHead(page).getByRole("button", { name, exact: true });
const reviewedTableNamed = (page: Page, tableName: string): Locator =>
  changeReview(page)
    .locator("[data-table-node]")
    .filter({ has: page.getByTestId("table-name").getByText(tableName, { exact: true }) });

async function openReview(page: Page, title: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openProposalsTab(page);
  await openProposal(page, title);
  await reviewOpenedProposal(page, title);
}

/** Hands over one change of somebody else and applies it at once, as an edit of its own. */
async function changeAsSomebodyElse(page: Page, change: Operation): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations: [change], undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}

test("PR-03.1 PR-03.2 PR-03.4 a proposal is drawn applied, with each change, its values and the counts", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add wishlists", previewChanges);
  await openReview(page, "Add wishlists");
  await expect(reviewedTableNamed(page, "wishlists")).toHaveAttribute("data-change", "added");
  await expect(reviewedTable(page, "users")).toHaveAttribute("data-change", "changed");
  await expect(reviewedTable(page, "archived_orders")).toHaveAttribute("data-change", "removed");
  await expect(reviewedTable(page, "payments")).not.toHaveAttribute("data-change");
  await expect(reviewHead(page)).toContainText("through the API");

  await expect(reviewRow(page, "email renamed to email_address")).toBeVisible();
  await expect(reviewRow(page, "price_cents: integer to bigint")).toBeVisible();
  await expect(reviewCounts(page)).toContainText("and 1 layout change");
  await expect(reviewRow(page, "audit_events")).toHaveCount(0);
  await showLayoutChanges(page).check();
  await expect(reviewRow(page, "audit_events")).toContainText("moved");
  await nextReviewStep(page).click();
  await expect(reviewStep(page)).toContainText(/^\s*1 of \d+/);
});

for (const place of ["editor", "design preview"] as const) {
  test(`PR-03.3 Hide unchanged leaves what changes and where its lines end, and moves nothing, in the ${place}`, async ({
    page,
    request,
    server,
  }) => {
    if (place === "editor") {
      await shareShopWithMember(page, request, "edit");
      const token = await makeProposingToken(request);
      await sendProposal(server.origin, token, "Add wishlists", previewChanges);
      await openReview(page, "Add wishlists");
    } else {
      await setUpThroughApi(request);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await openProposalsPreview(page);
      await openProposal(page, "Add wishlists");
      await reviewOpenedProposal(page, "Add wishlists");
    }
    const tables = changeReview(page).locator("[data-table-node]");
    const tableCount = await tables.count();
    const placesOf = () =>
      tables.evaluateAll((nodes) =>
        Object.fromEntries(
          nodes.map((node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [node.getAttribute("data-table-node")!, [x, y, width, height].map(Math.round)];
          }),
        ),
      );
    const placesBefore = await placesOf();
    await expect(reviewedTable(page, "shipment_events")).toBeVisible();

    await hideUnchanged(page).check();
    await expect(reviewedTable(page, "shipment_events")).toHaveCount(0);
    // It changes itself, a line of a changed table ends at it, or its place changes.
    for (const tableId of ["users", "categories", "audit_events"]) {
      await expect(reviewedTable(page, tableId)).toBeVisible();
    }
    const placesWhileHidden = await placesOf();
    expect(Object.keys(placesWhileHidden).length).toBeLessThan(tableCount);
    expect(placesBefore).toMatchObject(placesWhileHidden);
    await expect(
      changeReview(page).locator('[data-id="shipment_events.shipment_id->shipments.id"]'),
    ).toHaveCount(0);

    await hideUnchanged(page).uncheck();
    await expect(tables).toHaveCount(tableCount);
    expect(await placesOf()).toEqual(placesBefore);
  });
}

test("PR-03.6 it edits and saves nothing, follows somebody else, and leaves the editor as it was", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Longer mail addresses", [
    { op: "column.update", id: "users.email", set: { type: varchar(320) } },
  ]);
  const connection = await followLiveConnection(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await openProposalsTab(page);
  await openProposal(page, "Longer mail addresses");
  await clickHeader(page, "orders");
  const selectedNodes = page.locator(".svelte-flow__node.selected");
  await expect(selectedNodes).toHaveAttribute("data-id", "orders");

  await reviewOpenedProposal(page, "Longer mail addresses");
  await nextReviewStep(page).click();
  await page.keyboard.press("Escape");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(selectedNodes).toHaveCount(1);
  await expect(selectedNodes).toHaveAttribute("data-id", "orders");
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "Edit" })
    .click();
  await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
  await page.keyboard.press("Escape");
  expect((await storedDiagram(page)).revision).toBe(1);

  await reviewOpenedProposal(page, "Longer mail addresses");
  await expect(reviewNotice(page)).toHaveText("");
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await changeAsSomebodyElse(adminPage, {
    op: "column.update",
    id: "users.email",
    set: { type: varchar(280) },
  });
  await expect(reviewNotice(page)).toHaveText(diagramHasChanged);
  // PR-05.3: the value then, now and proposed.
  const changedRow = reviewRow(page, "email: varchar(280) to varchar(320)");
  await expect(changedRow).toContainText("Edited since");
  await expect(changedRow).toContainText("email: varchar(255) to varchar(280)");
  await expect(changeReview(page).getByTestId("change-review-edited-since")).toBeVisible();
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  expect(connection.sentBatches).toEqual([]);
  await adminPage.context().close();
});

test("PR-05.2 what does not fit says which change and why in names, and fits again after the undo", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Say why a coupon ends", [
    { op: "column.add", table_id: "coupons", column: { id: "reason", name: "reason" } },
  ]);
  await openReview(page, "Say why a coupon ends");
  await expect(applyChanges(page)).toBeEnabled();
  const adminPage = await openShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await clickHeader(adminPage, "coupons");
  await adminPage.keyboard.press("Delete");
  await expect(card(adminPage, "coupons")).toHaveCount(0);

  const expectMisfit = async () => {
    await expect(reviewRefusal(page)).toHaveText(
      "Add column reason: the table coupons was deleted.",
    );
    await expect(applyChanges(page)).toBeDisabled();
    // The diagram as it is, and what was meant.
    await expect(reviewedTable(page, "coupons")).toHaveCount(0);
    await expect(reviewedTable(page, "orders")).toBeVisible();
    await expect(reviewRow(page, "coupons")).toBeVisible();
    await expect(reviewRow(page, "reason")).toBeVisible();
    await expect(hideUnchanged(page)).toHaveCount(0);
  };
  await expectMisfit();
  // Also when it is opened like that.
  await closeReview(page).click();
  await reviewOpenedProposal(page, "Say why a coupon ends");
  await expectMisfit();

  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(reviewRefusal(page)).toHaveCount(0);
  await expect(applyChanges(page)).toBeEnabled();
  await expect(reviewedTable(page, "coupons")).toHaveAttribute("data-change", "changed");
  await adminPage.context().close();
});

test("PR-07.4 the review follows the level of the person and the state of the proposal", async ({
  page,
  request,
  server,
}) => {
  const memberId = await shareShopWithMember(page, request, "view");
  const token = await makeProposingToken(request);
  await sendProposal(server.origin, token, "Add the day of birth");
  await openReview(page, "Add the day of birth");
  const expectNothingToDecide = async () => {
    await expect(applyChanges(page)).toHaveCount(0);
    await expect(reviewHead(page).getByRole("button")).toHaveCount(0);
    await expect(reviewHead(page)).toContainText("People who can edit this diagram decide");
  };
  await expectNothingToDecide();
  await grantLevel(request, memberId, "edit");
  await expect(applyChanges(page)).toBeEnabled();
  await expect(headButton(page, "Decline")).toBeVisible();
  await grantLevel(request, memberId, "comment");
  await expectNothingToDecide();
  await grantLevel(request, memberId, "edit");

  await headButton(page, "Decline").click();
  const dialog = page.getByRole("dialog", { name: "Decline this proposal?" });
  await dialog.getByRole("textbox").fill("Not now.");
  // Escape closes the question alone.
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(headButton(page, "Decline")).toBeFocused();
  await headButton(page, "Decline").click();
  await dialog.getByRole("button", { name: "Decline", exact: true }).click();
  await expect(reviewHead(page)).toContainText("Declined");
  await expect(applyChanges(page)).toHaveCount(0);
  await headButton(page, "Reopen").click();
  await expect(applyChanges(page)).toBeEnabled();
  await closeReview(page).click();
  await expect(proposalHead(page)).toContainText("Open");
});

test("PR-05.2 PR-05.3 PR-07.4 the preview's review says the same", async ({ page, request }) => {
  await setUpThroughApi(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openProposalsPreview(page);
  const splitNames = "Split the name of a user into first name and last name";
  await openProposal(page, splitNames);
  await reviewOpenedProposal(page, splitNames);
  await expect(applyChanges(page)).toBeEnabled();
  await expect(reviewRow(page, "Edited since")).toContainText("name: varchar(80) to varchar(120)");
  await headButton(page, "Delete").click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(changeReview(page)).toHaveCount(0);

  await proposalListTab(page, "Closed").click();
  await openProposal(page, "Rename suppliers to vendors");
  await reviewOpenedProposal(page, "Rename suppliers to vendors");
  await expect(applyChanges(page)).toHaveCount(0);
  await headButton(page, "Reopen").click();
  await expect(applyChanges(page)).toBeDisabled();
  await expect(reviewRefusal(page)).toHaveText(
    "Add column email: the table supplier_contacts was deleted.",
  );
});
