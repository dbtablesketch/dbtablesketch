// Hiding the discussion badges (DS-08), and the pictures and views that never have them, against the real
// binary.
import type { Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";
import { pressOnLayout } from "../e2e/keyboard-layout-events";
import { compareWithCurrent, exitCompare } from "../e2e/version-compare-pages";
import { openHistoryTab, openVersionPreview, tagVersion } from "../e2e/version-pages";
import {
  onlineShopId,
  openOnlineShop,
  pageInAnotherBrowser,
  renameDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { storeDiagram } from "./dashboard-pages";
import { pins, startCanvasThreadThroughApi } from "./canvas-thread-steps";
import { badgeOf, badges, badgesShortcut } from "./discussion-badge-steps";
import {
  discussedObject,
  discussionRow,
  discussionsTab,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const badgesItem = (page: Page) =>
  page.getByRole("menuitemcheckbox", { name: "Show discussion badges" });

async function openDiscussedShop(page: Page): Promise<void> {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Why two totals?", orders);
  await startCanvasThreadThroughApi(page.request, "Which currency?", orders, { x: 200, y: 130 });
  await openWholeShop(page);
  await expect(badgeOf(page, "orders")).toBeVisible();
}

async function openWholeShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await expect(header(page, "orders")).toBeInViewport();
}

async function openViewMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
}

test("DS-08.1 the menu and the shortcut hide the badges, for every diagram of this browser alone", async ({
  page,
  browser,
  server,
}) => {
  await openDiscussedShop(page);
  await openViewMenu(page);
  await expect(badgesItem(page)).toBeChecked();
  await badgesItem(page).click();
  await expect(badges(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);

  await page.keyboard.press(badgesShortcut);
  await expect(badgeOf(page, "orders")).toBeVisible();
  // The key at the US place of ; on a German keyboard.
  await pressOnLayout(page, { key: "ö", code: "Semicolon", ctrlKey: true, altKey: true });
  await expect(badges(page)).toHaveCount(0);

  await page.reload();
  await expect(header(page, "orders")).toBeInViewport();
  await openViewMenu(page);
  await expect(badgesItem(page)).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(badges(page)).toHaveCount(0);

  const otherId = await storeDiagram(page.request, { name: "Other", tableCount: 1 });
  await page.goto(`/d/${otherId}`);
  await expect(page.getByTestId("editor-title")).toHaveText("Other");
  await openViewMenu(page);
  await expect(badgesItem(page)).not.toBeChecked();

  const otherPage = await pageInAnotherBrowser(browser, server.origin);
  await openWholeShop(otherPage);
  await expect(badgeOf(otherPage, "orders")).toBeVisible();
  await otherPage.context().close();
});

test("DS-08.2 with the badges hidden the panel, Discuss and Show on canvas work as before", async ({
  page,
}) => {
  await openDiscussedShop(page);
  await page.keyboard.press(badgesShortcut);
  await expect(badges(page)).toHaveCount(0);

  await header(page, "orders").click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Discuss/ }).click();
  await expect(discussedObject(page)).toContainText("orders");
  await newDiscussionField(page).fill("Which currency?");
  await panelButton(page, "Send").click();
  await panelButton(page, "Back").click();
  await openDiscussion(page, "Why two totals?");
  await panelButton(page, "Show on canvas").click();
  await expect(card(page, "orders")).toBeInViewport();
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await expect(discussedObject(page)).toContainText("orders");
  await expect(badges(page)).toHaveCount(0);
});

test("DS-08.3 the exported image is the same with the badges shown and hidden", async ({
  page,
}) => {
  await openDiscussedShop(page);
  const exportPng = async () => downloadBytes(page, await openExportWithFormat(page, "PNG"));
  const withBadges = await exportPng();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press(badgesShortcut);
  await expect(badges(page)).toHaveCount(0);
  const without = await exportPng();
  expect(withBadges.length).toBeGreaterThan(1000);
  expect(withBadges.equals(without)).toBe(true);
});

/** The picture the server has once the page sent one after a save of the diagram under this name. */
async function storedPicture(
  page: Page,
  addressEnd: "/thumbnail" | "/share-image",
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
  test(`DS-08.3 the picture of ${addressEnd} is the same with a discussion and without one`, async ({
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

    await startDiscussionThroughApi(page.request, "Why two totals?", orders);
    await startCanvasThreadThroughApi(page.request, "Which currency?", orders, { x: 200, y: 130 });
    await openOnlineShop(page, "Corner shop");
    await page.keyboard.press("Shift+1");
    await expect(badgeOf(page, "orders")).toBeVisible();
    const withBadges = await storedPicture(page, addressEnd, pictureAddress, "Market shop");
    expect(withBadges.length).toBeGreaterThan(500);
    // Neither picture has the diagram's name in it.
    expect(withBadges.equals(without)).toBe(true);
  });
}

test("DS-08.3 presenting, a version's page and the comparison of versions have no badges", async ({
  page,
}) => {
  await openDiscussedShop(page);
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(card(page, "orders")).toBeVisible();
  await expect(badges(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(badgeOf(page, "orders")).toBeVisible();

  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await compareWithCurrent(page, "First draft");
  await expect(badges(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(0);
  await exitCompare(page).click();
  await expect(badgeOf(page, "orders")).toBeVisible();

  const versionPage = await openVersionPreview(page, "First draft");
  await expect(card(versionPage, "orders")).toBeAttached();
  await versionPage.waitForLoadState("networkidle");
  await expect(badges(versionPage)).toHaveCount(0);
  await expect(pins(versionPage)).toHaveCount(0);
});

test("DS-08.2 the unread number on the tab stays with the badges hidden", async ({ page }) => {
  await openDiscussedShop(page);
  await page.keyboard.press(badgesShortcut);
  await page.route("**/discussions/summary", async (route) => {
    const answer = await route.fetch();
    const summary = (await answer.json()) as Record<string, unknown>;
    await route.fulfill({ response: answer, json: { ...summary, unread_count: 3 } });
  });
  await page.reload();
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*3\s*unread$/);
  await expect(badges(page)).toHaveCount(0);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Why two totals?")).toBeVisible();
});
