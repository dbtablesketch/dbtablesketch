// The review of changes on a live diagram, against the real binary (AI-07.3, AI-07.4, PR-03.6): it
// follows what somebody else does, applies what was seen or nothing, and one undo takes it back for
// everybody.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Page } from "@playwright/test";

import { card, clickHeader, tableCount } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  reviewedTable,
  reviewNotice,
  reviewOutcome,
  reviewRefusal,
  reviewRow,
} from "../e2e/change-review-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { openOnlineShop, renameDiagram, storedDiagram, storedDocument } from "./diagram-steps";
import { openFollowedShopForAdmin, openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const diagramHasChanged =
  "The diagram has changed. These are the changes made to the diagram as it is now.";

/** Adds a table, renames a column of users and deletes the coupons. */
const operations: Operation[] = [
  {
    op: "table.add",
    table: {
      id: "wishlists",
      name: "wishlists",
      columns: [
        {
          id: "wishlists.id",
          name: "id",
          type: { name: "uuid", params: [], array_dims: 0 },
          primary_key: true,
        },
      ],
    },
  },
  { op: "column.update", id: "users.email", set: { name: "email_address" } },
  { op: "table.delete", id: "coupons" },
];
const request = {
  title: "Add wishlists",
  operations,
  undoLabel: "Apply changes from an answer",
};

/** Hands over one change of somebody else and applies it at once, as an edit of its own. */
async function changeAsSomebodyElse(page: Page, change: Operation): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations: [change], undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}

async function deleteTable(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.keyboard.press("Delete");
  await expect(card(page, tableId)).toHaveCount(0);
}

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

test("AI-07.3 AI-07.4 PR-03.6 it follows somebody else's changes, applies what is listed now, and one undo takes it back for both", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await handOverChanges(page, request);
  await expectReview(page, "Add wishlists");
  expect((await storedDiagram(page)).revision).toBe(1);

  // Something else: it shows on the canvas, and the list and Apply stay as they were.
  await deleteTable(adminPage, "categories");
  await expect(reviewedTable(page, "categories")).toHaveCount(0);
  await expect(reviewNotice(page)).toHaveText("");
  await expect(applyChanges(page)).toBeEnabled();

  // Something that is listed.
  await changeAsSomebodyElse(adminPage, {
    op: "column.update",
    id: "users.email",
    set: { name: "mail" },
  });
  await expect(reviewNotice(page)).toHaveText(diagramHasChanged);
  await expect(reviewRow(page, "mail renamed to email_address")).toBeVisible();

  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  expect(await reviewOutcome(page)).toEqual({ outcome: "applied" });
  // 17 tables, one deleted by the other person, one by the changes, and a new one.
  for (const openPage of [page, adminPage]) {
    await expect(tableCount(openPage)).toContainText(/(^|\D)16 tables/);
  }
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  expect(await storedTableNames(page)).not.toContain("coupons");

  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => storedTableNames(page)).not.toContain("wishlists");
  const { tables } = (await storedDocument(page)).document.schema;
  expect(tables.map(({ id }) => id)).toContain("coupons");
  expect(tables.map(({ id }) => id)).not.toContain("categories");
  const users = tables.find(({ id }) => id === "users");
  expect(users?.columns.find(({ id }) => id === "users.email")?.name).toBe("mail");
  for (const openPage of [page, adminPage]) {
    await expect(tableCount(openPage)).toContainText(/(^|\D)16 tables/);
  }
  await adminPage.context().close();
});

test("AI-07.3 changes that no longer fit say why in names, and fit again after the other person's undo", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await handOverChanges(page, request);
  await expectReview(page, "Add wishlists");

  await deleteTable(adminPage, "users");
  await expect(reviewRefusal(page)).toHaveText(/^Change 2 cannot be made: .*users\.email/);
  await expect(applyChanges(page)).toBeDisabled();
  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(reviewRefusal(page)).toHaveCount(0);
  await expect(applyChanges(page)).toBeEnabled();
  await closeReview(page).click();
  expect(await reviewOutcome(page)).toEqual({ outcome: "closed" });
  expect(await storedTableNames(page)).not.toContain("wishlists");
  await adminPage.context().close();
});

test("PR-03.6 nothing is sent while the review is open, and Apply is one batch", async ({
  page,
  request: teamOwner,
  browser,
  server,
}) => {
  await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  const { page: adminPage, connection } = await openFollowedShopForAdmin(browser, server.origin);
  await adminPage.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await handOverChanges(adminPage, request);
  await expectReview(adminPage, "Add wishlists");
  await renameDiagram(page, "Corner shop");
  await expect(adminPage).toHaveTitle(/^Corner shop/);
  expect(connection.sentBatches).toEqual([]);
  await applyChanges(adminPage).click();
  await expect(changeReview(adminPage)).toHaveCount(0);
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  expect(connection.sentBatches).toHaveLength(1);
  await adminPage.context().close();
});

test("RT-04.3 with a lower level the review stays and Apply goes, until the level is back", async ({
  page,
  request: teamOwner,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const memberId = await shareShopWithMember(page, teamOwner, "edit");
  await openOnlineShop(page);
  await handOverChanges(page, request);
  await expectReview(page, "Add wishlists");
  await grantLevel(teamOwner, memberId, "view");
  await expect(reviewRefusal(page)).toContainText("You can no longer edit this diagram.");
  await expect(applyChanges(page)).toBeDisabled();
  await expect(reviewedTable(page, "coupons")).toHaveAttribute("data-change", "removed");
  await grantLevel(teamOwner, memberId, "edit");
  await expect(applyChanges(page)).toBeEnabled();
  await applyChanges(page).click();
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
});
