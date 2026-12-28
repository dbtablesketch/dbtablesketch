// The discussion badges on the editor's canvas (DS-03) against the real binary: their numbers, the way to
// the discussions of an object, and what they leave free.
import type { Page } from "@playwright/test";

import { boxOf, card, groupHeader, header, note } from "../e2e/canvas-behavior-pages";
import { chooseMenuItem, withOptimizedView } from "../e2e/canvas-diagrams";
import { shareShopWithMember } from "./access-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  areMeeting,
  badgeOf,
  badges,
  expectBadgesMoveNothing,
  expectNothingCovered,
  zoomTo,
} from "./discussion-badge-steps";
import {
  answerThroughApi,
  discussionRow,
  discussionRows,
  discussionsAddress,
  discussionsPanel,
  discussionsTab,
  goBackToList,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { namesAt, openForMemberAndAdmin, selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const users = { kind: "table", id: "users" } as const;
const sales = { kind: "group", id: "sales" } as const;
const reviewNote = { kind: "note", id: "note-review-key" } as const;

/** The shop with all of it in view. */
async function openWholeShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await expect(header(page, "orders")).toBeInViewport();
}

/** The page becomes visible again, which reads the numbers anew. */
const comeBack = (page: Page) => setPageVisibility(page, "visible");

test("DS-03.1 a badge has the number of open discussions and goes with the last one", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const { request } = page;
  await startDiscussionThroughApi(request, "What is this for?");
  await startDiscussionThroughApi(request, "Why two totals?", orders);
  const ofSales = await startDiscussionThroughApi(request, "One group?", sales);
  const ofNote = await startDiscussionThroughApi(request, "Still true?", reviewNote);
  const ofUsers = await startDiscussionThroughApi(request, "Who is in here?", users);
  await openWholeShop(page);
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 1 open discussion");
  await expect(badgeOf(page, "sales")).toHaveAccessibleName("Sales, 1 open discussion");
  await expect(badgeOf(page, "note-review-key")).toHaveText("1");
  // The whole diagram has none.
  await expect(badges(page)).toHaveCount(4);

  // An own one counts at once.
  await header(page, "orders").click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Discuss/ }).click();
  await newDiscussionField(page).fill("Which currency?");
  await panelButton(page, "Send").click();
  await expect(badgeOf(page, "orders")).toHaveText("2");
  await panelButton(page, "Resolve").click();
  await expect(badgeOf(page, "orders")).toHaveText("1");

  await resolveThroughApi(request, ofSales);
  expect((await request.delete(`${discussionsAddress}/${ofNote}`)).ok()).toBe(true);
  const attached = await request.put(`${discussionsAddress}/${ofUsers}/anchor`, {
    data: { anchor: orders },
  });
  expect(attached.status()).toBe(200);
  await comeBack(page);
  await expect(badgeOf(page, "orders")).toHaveText("2");
  await expect(badges(page)).toHaveCount(1);
});

test("DS-03.2 a click on a badge and Enter on it list the open discussions of its object", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Why two totals?", orders);
  await startDiscussionThroughApi(page.request, "Which currency?", orders);
  const old = await startDiscussionThroughApi(page.request, "Settled long ago", orders);
  await resolveThroughApi(page.request, old);
  await startDiscussionThroughApi(page.request, "One group?", sales);
  await openWholeShop(page);

  await badgeOf(page, "orders").click();
  await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(discussionRows(page)).toHaveCount(2);
  await expect(discussionRow(page, "Which currency?")).toBeVisible();
  // Nothing was selected, and nothing moved.
  await expect(page.locator('.svelte-flow__node[data-id="orders"]')).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await panelButton(page, "All discussions").click();
  await expect(discussionRows(page)).toHaveCount(3);

  // From the Resolved tab too, since the badge counts open ones.
  await discussionsPanel(page).getByRole("tab", { name: "Resolved", exact: true }).click();
  await expect(discussionRow(page, "Settled long ago")).toBeVisible();
  await badgeOf(page, "sales").focus();
  await page.keyboard.press("Enter");
  await expect(discussionRows(page)).toHaveCount(1);
  await expect(discussionRow(page, "One group?")).toBeVisible();
});

test("DS-03.2 with Tab a badge comes right after its object, and back", async ({ page }) => {
  await storeOnlineShop(page);
  for (const anchor of [orders, sales, reviewNote]) {
    await startDiscussionThroughApi(page.request, "Why?", anchor);
  }
  await openWholeShop(page);
  await expect(badges(page)).toHaveCount(3);
  const focused = page.locator(":focus");

  await groupHeader(page, "sales").focus();
  await page.keyboard.press("Tab");
  await expect(badgeOf(page, "sales")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(groupHeader(page, "sales")).toBeFocused();
  await note(page, "note-review-key").focus();
  await page.keyboard.press("Tab");
  await expect(badgeOf(page, "note-review-key")).toBeFocused();

  const table = page.locator('.svelte-flow__node[data-id="orders"]');
  await badgeOf(page, "orders").focus();
  await page.keyboard.press("Shift+Tab");
  // The table itself, or the last of its comment icons.
  await expect(table.and(focused).or(table.locator(":focus"))).toHaveCount(1);
});

test("DS-03.3 badges are drawn only with columns' names, and cover nothing at any level", async ({
  page,
}) => {
  await withOptimizedView(page);
  await storeOnlineShop(page);
  for (const anchor of [orders, users, sales, reviewNote, { kind: "table", id: "products" }]) {
    await startDiscussionThroughApi(page.request, "Why?", anchor as typeof orders);
  }
  await openWholeShop(page);
  for (const percent of [100, 50, 33, 25]) {
    await zoomTo(page, percent);
    await expect(badges(page).first(), `at ${percent}%`).toBeVisible();
    await expectNothingCovered(page, `at ${percent}%`);
  }
  await zoomTo(page, 10);
  await expect(card(page, "orders")).toBeVisible();
  await expect(badges(page)).toHaveCount(0);

  await zoomTo(page, 50);
  await expect(badgeOf(page, "orders")).toBeVisible();
  await card(page, "orders").locator("[data-collapse-toggle]").dispatchEvent("click");
  await expect(badgeOf(page, "orders")).toHaveCount(0);
  await expect(badges(page).first()).toBeVisible();
});

test("DS-03.3 a badge changes no size or place of anything on the canvas", async ({ page }) => {
  await storeOnlineShop(page);
  for (const anchor of [orders, sales, reviewNote]) {
    await startDiscussionThroughApi(page.request, "Why?", anchor);
  }
  await openWholeShop(page);
  await expectBadgesMoveNothing(page, [100, 50]);
});

test("DS-03.3 a badge and the name of somebody who has its table selected leave each other room", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server });
  await startDiscussionThroughApi(request, "Why two totals?", orders);
  await comeBack(page);
  await selectTable(adminPage, "orders");
  await expect(namesAt(page, "orders")).toBeVisible();
  await expect(badgeOf(page, "orders")).toBeVisible();
  await expect
    .poll(async () =>
      areMeeting(await boxOf(badgeOf(page, "orders")), await boxOf(namesAt(page, "orders"))),
    )
    .toBe(false);
  await adminPage.context().close();
});

test("DS-03.4 what somebody else writes is unread on the badge, the discussion and the tab", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  // The first look, before anything is there.
  await openWholeShop(page);
  await openDiscussionsTab(page);
  const ofOrders = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await startDiscussionThroughApi(page.request, "An own one", sales);
  await comeBack(page);
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 1 open discussion, 1 unread");
  await expect(badgeOf(page, "orders").locator("[data-unread-dot]")).toBeVisible();
  await expect(badgeOf(page, "sales")).toHaveAccessibleName("Sales, 1 open discussion");
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);
  await expect(discussionRow(page, "Why two totals?")).toContainText("Unread");

  await openDiscussion(page, "Why two totals?");
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 1 open discussion");
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await goBackToList(page);

  // Unread only in the other tab of the list: Mark all as read is there for it too.
  await answerThroughApi(request, ofOrders, "One is a copy.");
  await resolveThroughApi(request, ofOrders);
  await comeBack(page);
  await expect(discussionRow(page, "Why two totals?")).toHaveCount(0);
  await expect(discussionsTab(page)).toHaveAccessibleName(/1\s*unread$/);
  await panelButton(page, "Mark all as read").click();
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await expect(panelButton(page, "Mark all as read")).toBeDisabled();
});

test("DS-03.1 an undone table has its badge again", async ({ page }) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Why two totals?", orders);
  await openWholeShop(page);
  await expect(badgeOf(page, "orders")).toBeVisible();
  await selectTable(page, "orders");
  await page.keyboard.press("Delete");
  await expect(card(page, "orders")).toHaveCount(0);
  await expect(badges(page)).toHaveCount(0);
  await chooseMenuItem(page, "Edit", "Undo");
  await expect(badgeOf(page, "orders")).toBeVisible();
});
