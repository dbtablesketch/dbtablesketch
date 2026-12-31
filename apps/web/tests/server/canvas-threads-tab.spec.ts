// The Threads tab of the right panel (DS-12.5) and what keeps canvas threads and discussions apart
// (DS-12.6), against the real binary. The page is a member of the shop's team, `request` is the team's
// owner.
import type { Page } from "@playwright/test";

import { boxOf, card } from "../e2e/canvas-behavior-pages";
import { readTeamId, shareShopWithMember } from "./access-steps";
import {
  bubble,
  bubbleMessage,
  expectPinInMiddle,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  rightPanel,
  startCanvasThreadThroughApi,
  threadRow,
  threadRows,
  threadsPanel,
  threadsTab,
} from "./canvas-thread-steps";
import { cardOf, openCardMenu } from "./dashboard-pages";
import { onlineShopId, pageInAnotherBrowser, storeOnlineShop } from "./diagram-steps";
import { openWholeShop, orders, users } from "./discussed-shop";
import { badgeOf, badges } from "./discussion-badge-steps";
import {
  discussionRows,
  discussionsPanel,
  discussionsTab,
  messageShown,
  openDiscussionsTab,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const free = { kind: "diagram" } as const;
const placeOnTable = { x: 60, y: 80 };

const showOnCanvas = (page: Page) =>
  threadsPanel(page).getByRole("button", { name: "Show on canvas" }).click();

test("DS-12.5 the tab lists open and resolved threads by what they are about, and opens one there", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  await startCanvasThreadThroughApi(request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(
    request,
    "Who sells this?",
    { kind: "group", id: "catalog" },
    { x: 200, y: 10 },
  );
  await startCanvasThreadThroughApi(request, "Returns go here.", free, { x: 300, y: -60 });
  const settled = await startCanvasThreadThroughApi(request, "Settled", free, { x: 0, y: -60 });
  await resolveThroughApi(request, settled);
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*4\s*unread$/);

  await openThreadsTab(page);
  const objects = threadRows(page).locator("[data-discussed-object]");
  await expect(objects).toHaveText([/On the canvas/, /Catalog/, /orders/]);
  await threadsPanel(page).getByRole("tab", { name: "Resolved", exact: true }).click();
  await expect(threadRows(page)).toHaveText([/Settled/]);
  await threadsPanel(page).getByRole("tab", { name: "Open", exact: true }).click();

  await openThreadInTab(page, "Why two totals?");
  await expect(bubble(page)).toHaveCount(0);
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*3\s*unread$/);
  await threadsPanel(page).getByRole("button", { name: "Back" }).click();
  await expect(threadRows(page)).toHaveCount(3);
  // A thread begins on the canvas.
  await expect(threadsPanel(page).getByRole("button", { name: /^New/ })).toHaveCount(0);
});

test("DS-12.5 the list has 50 threads at a time", async ({ page }) => {
  await storeOnlineShop(page);
  for (let number = 1; number <= 55; number += 1) {
    await startCanvasThreadThroughApi(page.request, `Question ${number}.`, free, {
      x: number * 40,
      y: -200,
    });
  }
  const listed: string[] = [];
  page.on("request", (sent) => {
    const { pathname, searchParams } = new URL(sent.url());
    if (pathname.endsWith("/discussions")) {
      listed.push(`${searchParams.get("kind")}, ${searchParams.has("cursor")}`);
    }
  });
  await openWholeShop(page);
  await openThreadsTab(page);
  await expect(threadRow(page, "Question 55.")).toBeVisible();
  const list = threadsPanel(page).locator("#discussions-list");
  await expect(async () => {
    await list.evaluate((element) => (element.scrollTop = element.scrollHeight));
    await expect(threadRow(page, "Question 1.")).toBeInViewport({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  // The live connection can have it read from its start once more.
  expect(new Set(listed)).toEqual(new Set(["canvas_thread, false", "canvas_thread, true"]));
});

test("DS-12.5 View > Threads and the command palette show and hide the tab", async ({ page }) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  const viewItem = page.getByRole("menuitemcheckbox", { name: "Threads", exact: true });
  const openViewMenu = () =>
    page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" }).click();
  await openViewMenu();
  await expect(viewItem).not.toBeChecked();
  await viewItem.click();
  await expect(threadsPanel(page)).toContainText("No open threads.");
  await openViewMenu();
  await expect(viewItem).toBeChecked();
  await viewItem.click();
  await expect(rightPanel(page)).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("threads");
  await palette.getByRole("option", { name: "Threads", exact: true }).click();
  await expect(threadsPanel(page)).toBeVisible();
});

test("DS-12.5 Show on canvas moves the canvas to the pin, also when its table was deleted", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(page.request, "Who is in here?", users, placeOnTable);
  await openWholeShop(page);
  await openThreadsTab(page);
  await openThreadInTab(page, "Why two totals?");
  await showOnCanvas(page);
  await expectPinInMiddle(page, pinNamed(page, /about table orders/));
  await expect(bubble(page)).toHaveCount(0);

  await page.keyboard.press("Shift+1");
  await selectTable(page, "users");
  await page.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await page.reload();
  await openThreadsTab(page);
  await expect(threadRow(page, "Who is in here?")).toContainText("Deleted table users");
  await openThreadInTab(page, "Who is in here?");
  await showOnCanvas(page);
  await expectPinInMiddle(page, pinNamed(page, /about deleted table users/));
});

test("DS-12.5 every tab of the right panel fits, also in a narrow window", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  await startCanvasThreadThroughApi(request, "Why two totals?", orders, placeOnTable);
  await startDiscussionThroughApi(request, "What is this for?");
  await expect(threadsTab(page)).toHaveAccessibleName(/unread$/);
  for (const [width, height] of [
    [1600, 1000],
    [900, 800],
    [330, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    if ((await rightPanel(page).count()) === 0) {
      await page.getByRole("button", { name: "Toggle the right panel" }).click();
    }
    for (const tab of [threadsTab(page), discussionsTab(page)]) {
      await tab.click();
      const panelBox = await boxOf(rightPanel(page));
      const boxes = await rightPanel(page)
        .getByRole("tablist", { name: "Right panel" })
        .getByRole("tab")
        .evaluateAll((tabs) => tabs.map((element) => element.getBoundingClientRect().toJSON()));
      const closeBox = await boxOf(
        rightPanel(page).getByRole("button", { name: "Close the right panel" }),
      );
      let end = panelBox.x;
      for (const { left, right } of boxes as { left: number; right: number }[]) {
        expect(left, `${width}`).toBeGreaterThanOrEqual(end - 0.5);
        end = right;
      }
      expect(end, `${width}`).toBeLessThanOrEqual(closeBox.x + 0.5);
      expect(closeBox.x + closeBox.width, `${width}`).toBeLessThanOrEqual(
        panelBox.x + panelBox.width,
      );
    }
  }
});

test("DS-12.6 threads and discussions keep to their own tab, number, badge and Mark all as read", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  await startCanvasThreadThroughApi(request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(request, "Who is in here?", users, placeOnTable);
  await startDiscussionThroughApi(request, "Is this used?", users);
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*2\s*unread$/);
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);
  await expect(badgeOf(page, "users")).toHaveAccessibleName("users, 1 open discussion, 1 unread");
  await expect(badges(page)).toHaveCount(1);

  await openDiscussionsTab(page);
  await expect(discussionRows(page)).toHaveText([/Is this used\?/]);
  await openThreadsTab(page);
  await expect(threadRows(page)).toHaveText([/Who is in here\?/, /Why two totals\?/]);
  await threadsPanel(page).getByRole("button", { name: "Mark all as read" }).click();
  await expect(threadsTab(page)).toHaveAccessibleName("Threads");
  await expect(pinNamed(page, /about table orders, no replies$/)).toBeVisible();
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);

  await startCanvasThreadThroughApi(request, "One more", free, { x: 300, y: -60 });
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*1\s*unread$/);
  await openDiscussionsTab(page);
  await discussionsPanel(page).getByRole("button", { name: "Mark all as read" }).click();
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*1\s*unread$/);
});

test("DS-12.6 a link opens a canvas thread at its pin, and a discussion in its tab", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const threadId = await startCanvasThreadThroughApi(
    page.request,
    "Returns go here.",
    free,
    // Out of view when the diagram opens.
    { x: 6000, y: 4000 },
  );
  const discussionId = await startDiscussionThroughApi(page.request, "What is this for?");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/d/${onlineShopId}?discussion=${threadId}`);
  await expect(bubbleMessage(page, "Returns go here.")).toBeVisible();
  await expect(bubble(page)).toBeFocused();
  await expectPinInMiddle(page, pinNamed(page, /^Thread by Ada Admin on the canvas/));
  await expect(rightPanel(page).getByRole("tab", { selected: true })).toHaveText(/^Issues/);
  await expect(page).toHaveURL(new RegExp(`/d/${onlineShopId}$`));

  await page.goto(`/d/${onlineShopId}?discussion=${discussionId}`);
  await expect(messageShown(page, "What is this for?")).toBeVisible();
  await expect(bubble(page)).toHaveCount(0);
});

test("DS-12.6 Move to names the discussions and the threads that go along", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "comment");
  const teamId = await readTeamId(request);
  for (const text of ["Why two totals?", "Is this used?", "Who owns this?", "Is this done?"]) {
    await startDiscussionThroughApi(request, text);
  }
  await startCanvasThreadThroughApi(request, "Returns go here.", free, { x: 300, y: -60 });
  await startCanvasThreadThroughApi(request, "Who is in here?", users, placeOnTable);
  const ownerPage = await pageInAnotherBrowser(browser, server.origin);
  await ownerPage.goto(`/?team=${teamId}`);
  await expect(cardOf(ownerPage, onlineShopId)).toBeVisible();
  await openCardMenu(ownerPage, onlineShopId);
  await ownerPage.getByRole("menuitem", { name: "Move to", exact: true }).click();
  await expect(ownerPage.locator("[data-move-outlook]")).toContainText(
    "Its 4 discussions and 2 threads go with it, and the people there can read them.",
  );
  await ownerPage.context().close();
});
