// Show threads, and the pictures and views that never have a pin (DS-13.5), against the real binary.
import type { Locator, Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import {
  browserThatHandsOver,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
} from "../e2e/change-review-pages";
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { compareWithCurrent, exitCompare } from "../e2e/version-compare-pages";
import { openHistoryTab, openVersionPreview, tagVersion } from "../e2e/version-pages";
import {
  bubble,
  bubbleMessage,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  pins,
  startCanvasThreadThroughApi,
  threadMenuItem,
  threadRows,
  threadsPanel,
  threadsTab,
  threadTool,
} from "./canvas-thread-steps";
import { storeDiagram } from "./dashboard-pages";
import {
  onlineShopId,
  openOnlineShop,
  pageInAnotherBrowser,
  renameDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { openWholeShop, orders } from "./discussed-shop";
import { badgeOf } from "./discussion-badge-steps";
import { resolveThroughApi, startDiscussionThroughApi } from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { shareOnlineShop } from "./sharing-steps";

test.use({ ...browserThatHandsOver, viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";
const free = { kind: "diagram" } as const;
const pinOnOrders = /about table orders/;
const controls = (page: Page): Locator => page.getByRole("toolbar", { name: "Canvas controls" });
const showThreads = (page: Page): Locator =>
  controls(page).getByRole("button", { name: "Show threads", exact: true });
const showComments = (page: Page): Locator =>
  controls(page).getByRole("button", { name: /^Show comments/ });
const viewItem = (page: Page): Locator =>
  page.getByRole("menuitemcheckbox", { name: "Show threads", exact: true });

const openViewMenu = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "View" }).click();

/** The shop with an open and a resolved thread, and a discussion with its badge. */
async function openShopWithThreads(page: Page): Promise<string> {
  await storeOnlineShop(page);
  const threadId = await startCanvasThreadThroughApi(page.request, question, orders, {
    x: 200,
    y: 130,
  });
  const settled = await startCanvasThreadThroughApi(page.request, "Settled", free, {
    x: 300,
    y: -60,
  });
  await resolveThroughApi(page.request, settled);
  await startDiscussionThroughApi(page.request, "Which currency?", orders);
  await openWholeShop(page);
  await expect(pins(page)).toHaveCount(2);
  return threadId;
}

test("DS-13.5 one click hides and shows every pin, and neither the badges nor the comments change", async ({
  page,
}) => {
  await openShopWithThreads(page);
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "true");
  const commentsPressed = await showComments(page).getAttribute("aria-pressed");
  await showThreads(page).click();
  await expect(pins(page)).toHaveCount(0);
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "false");
  await expect(badgeOf(page, "orders")).toBeVisible();
  await expect(showComments(page)).toHaveAttribute("aria-pressed", commentsPressed ?? "");

  await openViewMenu(page);
  await expect(viewItem(page)).not.toBeChecked();
  await viewItem(page).click();
  await expect(pins(page)).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await palette.getByRole("combobox").fill("Show threads");
  await palette.getByRole("option", { name: "Show threads" }).click();
  await expect(pins(page)).toHaveCount(0);

  await showComments(page).click();
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "false");
  await expect(pins(page)).toHaveCount(0);
});

test("DS-13.5 the choice is remembered for every diagram of this browser alone", async ({
  page,
  browser,
  server,
}) => {
  await openShopWithThreads(page);
  await showThreads(page).click();
  await expect(pins(page)).toHaveCount(0);
  await page.reload();
  await expect(header(page, "orders")).toBeInViewport();
  await expect(badgeOf(page, "orders")).toBeVisible();
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "false");
  await expect(pins(page)).toHaveCount(0);

  const otherId = await storeDiagram(page.request, { name: "Other", tableCount: 1 });
  await page.goto(`/d/${otherId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Other");
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "false");

  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await openWholeShop(otherPage);
  await expect(pins(otherPage)).toHaveCount(2);
  await otherPage.context().close();
});

test("DS-13.5 with the pins hidden the tab works, and an opened thread shows its own pin", async ({
  page,
}) => {
  const threadId = await openShopWithThreads(page);
  await showThreads(page).click();
  await expect(pins(page)).toHaveCount(0);
  await openThreadsTab(page);
  await expect(threadRows(page)).toHaveCount(1);
  await openThreadInTab(page, question);
  await expect(pins(page)).toHaveCount(1);
  await threadsPanel(page).getByRole("button", { name: "Show on canvas" }).click();
  await expect(pinNamed(page, pinOnOrders)).toBeInViewport({ ratio: 1 });
  await threadsPanel(page).getByRole("button", { name: "Back" }).click();
  await expect(pins(page)).toHaveCount(0);

  await page.goto(`/d/${onlineShopId}?discussion=${threadId}`);
  await expect(bubbleMessage(page, question)).toBeVisible();
  await expect(pins(page)).toHaveCount(1);
  await bubble(page).getByRole("button", { name: "Thread actions" }).click();
  await threadMenuItem(page, "Disconnect").click();
  await expect(pinNamed(page, /^Thread by Ada Admin on the canvas/)).toBeVisible();
  await expect(pins(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(0);
});

test("DS-13.5 the unread number stays with the pins hidden", async ({ page }) => {
  await openShopWithThreads(page);
  await showThreads(page).click();
  await page.route("**/discussions/summary", async (route) => {
    const answer = await route.fetch();
    const summary = (await answer.json()) as Record<string, unknown>;
    await route.fulfill({ response: answer, json: { ...summary, unread_canvas_thread_count: 3 } });
  });
  await page.reload();
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*3\s*unread$/);
  await expect(pins(page)).toHaveCount(0);
});

test("DS-13.5 choosing the Thread tool shows the pins", async ({ page }) => {
  await openShopWithThreads(page);
  await showThreads(page).click();
  await expect(pins(page)).toHaveCount(0);
  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  await expect(pins(page)).toHaveCount(2);
  await expect(showThreads(page)).toHaveAttribute("aria-pressed", "true");
});

test("DS-13.5 the exported image is the same with the pins shown and hidden", async ({ page }) => {
  await openShopWithThreads(page);
  const exportPng = async () => downloadBytes(page, await openExportWithFormat(page, "PNG"));
  const withPins = await exportPng();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await showThreads(page).click();
  await expect(pins(page)).toHaveCount(0);
  const without = await exportPng();
  expect(withPins.length).toBeGreaterThan(1000);
  expect(withPins.equals(without)).toBe(true);
});

/** The picture the server has once the page sent one after a save of the diagram under this name. */
async function storedPicture(
  page: Page,
  addressEnd: string,
  pictureAddress: string,
  diagramName: string,
): Promise<Buffer> {
  const stored = page.waitForResponse(
    (answer) =>
      answer.request().method() === "PUT" && new URL(answer.url()).pathname.endsWith(addressEnd),
  );
  await renameDiagram(page, diagramName);
  expect((await stored).ok()).toBe(true);
  const picture = await page.request.get(pictureAddress);
  expect(picture.status()).toBe(200);
  return picture.body();
}

for (const addressEnd of ["/thumbnail", "/share-image"] as const) {
  test(`DS-13.5 the picture of ${addressEnd} is the same with a pin and without one`, async ({
    page,
  }) => {
    await storeOnlineShop(page);
    const shareId = await shareOnlineShop(page.request);
    const pictureAddress =
      addressEnd === "/thumbnail"
        ? `/api/diagrams/${onlineShopId}/thumbnail`
        : `/api/shared/${shareId}/image.png`;
    await openWholeShop(page);
    const without = await storedPicture(page, addressEnd, pictureAddress, "Corner shop");

    await startCanvasThreadThroughApi(page.request, question, orders, { x: 200, y: 130 });
    await openOnlineShop(page, "Corner shop");
    await page.keyboard.press("Shift+1");
    await expect(pinNamed(page, pinOnOrders)).toBeVisible();
    const withPin = await storedPicture(page, addressEnd, pictureAddress, "Market shop");
    expect(withPin.length).toBeGreaterThan(500);
    expect(withPin.equals(without)).toBe(true);
  });
}

test("DS-13.5 presenting, a version, the comparison and a review of changes have no pin and no tool", async ({
  page,
}) => {
  await openShopWithThreads(page);
  const expectNone = async () => {
    await expect(pins(page)).toHaveCount(0);
    await expect(threadTool(page)).toHaveCount(0);
    await expect(showThreads(page)).toHaveCount(0);
    await page.keyboard.press("c");
    await expect(page.locator("[data-aimed-thread-pin]")).toHaveCount(0);
  };
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(card(page, "orders")).toBeVisible();
  await expectNone();
  await page.keyboard.press("Escape");
  await expect(pins(page)).toHaveCount(2);

  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await compareWithCurrent(page, "First draft");
  await expect(pins(page)).toHaveCount(0);
  await expect(page.locator("[data-aimed-thread-pin]")).toHaveCount(0);
  await exitCompare(page).click();
  await expect(pins(page)).toHaveCount(2);

  await handOverChanges(page, {
    title: "No coupons",
    operations: [{ op: "table.delete", id: "coupons" }],
    undoLabel: "No coupons",
  });
  await expectReview(page, "No coupons");
  await expect(pins(page)).toHaveCount(0);
  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(2);

  const versionPage = await openVersionPreview(page, "First draft");
  await expect(card(versionPage, "orders")).toBeAttached();
  await versionPage.waitForLoadState("networkidle");
  await expect(pins(versionPage)).toHaveCount(0);
  await expect(threadTool(versionPage)).toHaveCount(0);
  await expect(showThreads(versionPage)).toHaveCount(0);
});
