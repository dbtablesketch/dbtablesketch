// The threads pinned on the design preview's canvas (`?show=threads`): the tool, a pin and the bubble
// beside it, with a pretend server in the page.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  groupHeader,
  note,
  selectedTables,
} from "../e2e/canvas-behavior-pages";
import { setUpThroughApi } from "./account-steps";
import {
  bubble,
  canvas,
  expectBubbleBesidePin,
  newPin,
  newThreadField,
  openThreadsPreview,
  pinNamed,
  pins,
  rightPanel,
  selectTool,
  threadsPanel,
  threadsTab,
  threadTool,
} from "./canvas-thread-steps";
import { zoomTo } from "./discussion-badge-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

const pinOnOrders = /^Thread by Rezaul about table orders/;

async function clickWithTool(page: Page, point: { x: number; y: number }): Promise<void> {
  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  await page.mouse.click(point.x, point.y);
}

test("DS-11.1 the toolbar, C and the command palette choose the Thread tool, with a cursor of its own", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const cursorOver = (tableId: string) =>
    card(page, tableId).evaluate((element) => getComputedStyle(element).cursor);
  expect(await cursorOver("orders")).not.toContain("url(");

  await expect(threadTool(page)).toHaveAttribute("title", "Thread (C)");
  await threadTool(page).click();
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "false");
  expect(await cursorOver("orders")).toContain("url(");
  await page.keyboard.press("Escape");
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("v");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("Thread");
  await page
    .getByRole("option", { name: /^Thread\b/ })
    .first()
    .click();
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
});

test("DS-11.1 a click puts a pin with an empty field, and Send stores it and goes back to Select", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const countBefore = await pins(page).count();
  const table = await boxOf(card(page, "users"));
  const spot = { x: table.x + 50, y: table.y + 45 };
  await clickWithTool(page, spot);
  await expect(newPin(page)).toBeVisible();
  await expect(newThreadField(page)).toBeFocused();
  await expect(newThreadField(page)).toHaveValue("");
  await expect(bubble(page)).toContainText("users");
  // Nothing is stored yet, and the table is not selected.
  await expect(pins(page)).toHaveCount(countBefore);
  await expect(selectedTables(page)).toHaveCount(0);
  await expect(card(page, "users")).toHaveAttribute("aria-pressed", "false");

  await page.keyboard.type("Do users have a time zone?");
  await bubble(page).getByRole("button", { name: "Send" }).click();
  await expect(newPin(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(countBefore + 1);
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");
  await expect(bubble(page)).toContainText("Do users have a time zone?");
  const pin = pinNamed(page, "Thread by Shibbir about table users, no replies");
  const pinBox = await boxOf(pin);
  // Its point is where the click was.
  expect(Math.abs(pinBox.x + pinBox.width / 2 - spot.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(pinBox.y + pinBox.height - spot.y)).toBeLessThanOrEqual(1);
});

test("DS-11.1 the field names a group, and the canvas for its empty part and a note", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const header = await boxOf(groupHeader(page, "fulfillment"));
  await clickWithTool(page, { x: header.x + header.width - 12, y: header.y + 6 });
  await expect(bubble(page).locator("[data-discussed-object=group]")).toContainText("Fulfillment");
  await page.keyboard.press("Escape");

  const noteBox = await boxOf(note(page, "note-ungrouped"));
  await page.mouse.click(noteBox.x + 20, noteBox.y + 40);
  await expect(bubble(page)).toContainText("On the canvas");
  await page.keyboard.press("Escape");

  const empty = await emptyCanvasPoint(page);
  await page.mouse.click(empty.x, empty.y);
  await expect(bubble(page)).toContainText("On the canvas");
});

test("DS-11.1 Escape and a click elsewhere take an empty pin away, and typed text stays", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const countBefore = await pins(page).count();
  const spot = await emptyCanvasPoint(page);
  await clickWithTool(page, spot);
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(newPin(page)).toHaveCount(0);
  await expect(bubble(page)).toHaveCount(0);

  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  const table = await boxOf(card(page, "audit_events"));
  const elsewhere = { x: table.x + 30, y: table.y + 60 };
  await page.mouse.click(elsewhere.x, elsewhere.y);
  await expect(newPin(page)).toHaveCount(0);

  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.type("Half a thought");
  await page.mouse.click(elsewhere.x, elsewhere.y);
  await page.keyboard.press("Escape");
  await expect(newThreadField(page)).toHaveValue("Half a thought");
  await bubble(page).getByRole("button", { name: "Close" }).click();
  await expect(newPin(page)).toHaveCount(0);
  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toHaveValue("Half a thought");
  await expect(pins(page)).toHaveCount(countBefore);
});

test("DS-11.2 with the tool no line can be started from a column", async ({ page }) => {
  await openThreadsPreview(page);
  await card(page, "orders").hover();
  const dot = card(page, "orders").locator("[data-connection-handle]").first();
  await expect(dot).toHaveCSS("visibility", "visible");
  await page.keyboard.press("c");
  await expect(dot).toHaveCSS("visibility", "hidden");
  await page.keyboard.press("v");
  await expect(dot).toHaveCSS("visibility", "visible");
});

test("DS-11.1 with the tool a drag pans and puts no pin", async ({ page }) => {
  await openThreadsPreview(page);
  await page.keyboard.press("c");
  const before = await boxOf(card(page, "orders"));
  await page.mouse.move(before.x + 40, before.y + 30);
  await page.mouse.down();
  await page.mouse.move(before.x + 100, before.y + 70, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => Math.round((await boxOf(card(page, "orders"))).x - before.x))
    .toBe(60);
  await expect(newPin(page)).toHaveCount(0);
});

test("DS-12.1 every pin has its initials, its name and its signs", async ({ page }) => {
  await openThreadsPreview(page);
  const names: [name: string, shownText: string][] = [
    ["Thread by Raihan on the canvas, 1 reply, unread", "R"],
    ["Thread by Rezaul about table orders, 2 replies", "R"],
    ["Thread by Minhaz about group Catalog, no replies, unread", "M"],
    ["Thread by Shakib about table products, 1 reply, resolved", "S"],
    ["Thread by Minhaz about deleted table gift_cards, 1 reply", "M"],
    ["3 threads here, 2 open, unread", "2"],
  ];
  await expect(pins(page)).toHaveCount(names.length);
  for (const [name, shownText] of names) {
    const pin = canvas(page).getByRole("button", { name, exact: true });
    await expect(pin).toHaveText(shownText);
    await expect(pin.locator("[data-unread-dot]")).toHaveCount(name.endsWith("unread") ? 1 : 0);
    await expect(pin.locator("[data-resolved-sign]")).toHaveCount(
      name.endsWith("resolved") ? 1 : 0,
    );
  }
  // Two people with the same initial have their own colors.
  const fillOf = (name: RegExp) =>
    pinNamed(page, name)
      .locator("path")
      .last()
      .evaluate((path) => getComputedStyle(path).fill);
  expect(await fillOf(/^Thread by Raihan/)).not.toBe(await fillOf(/^Thread by Rezaul/));
});

test("DS-12.1 a click and Enter open the thread beside its pin and leave the right panel as it is", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const pin = pinNamed(page, pinOnOrders);
  await expect(rightPanel(page).getByRole("tab", { selected: true })).toHaveText(/^Issues/);
  await pin.click();
  await expect(bubble(page)).toContainText("Which time zone is placed_at in?");
  await expect(pin).toHaveAttribute("aria-expanded", "true");
  await expect(rightPanel(page).getByRole("tab", { selected: true })).toHaveText(/^Issues/);
  await expect(card(page, "orders")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");

  await rightPanel(page).getByRole("button", { name: "Close the right panel" }).click();
  await expect(rightPanel(page)).toHaveCount(0);
  const unreadPin = pinNamed(page, /^Thread by Raihan/);
  await unreadPin.focus();
  await page.keyboard.press("Enter");
  await expect(bubble(page)).toContainText("I would put the tables for returns here");
  await expect(rightPanel(page)).toHaveCount(0);
  // It is read now.
  await expect(unreadPin).toHaveAccessibleName("Thread by Raihan on the canvas, 1 reply");
});

test("DS-12.1 of the threads at one spot one is chosen", async ({ page }) => {
  await openThreadsPreview(page);
  await pinNamed(page, /^3 threads here/).click();
  await expect(bubble(page).locator("[data-gathered-thread]")).toHaveCount(3);
  await bubble(page)
    .getByRole("button", { name: /^Rezaul/ })
    .click();
  await expect(bubble(page)).toContainText("Two teams want this corner.");
  await expect(bubble(page)).toBeFocused();
});

test("DS-13.4 zoomed far out pins that would cover each other are one, and a click parts them", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const countBefore = await pins(page).count();
  await zoomTo(page, 10);
  const gathered = pinNamed(page, /^\d+ threads here/).first();
  await expect(gathered).toBeVisible();
  const countFarOut = await pins(page).count();
  expect(countFarOut).toBeLessThan(countBefore);
  await gathered.click();
  await expect(bubble(page)).toHaveCount(0);
  await expect.poll(() => pins(page).count()).toBeGreaterThan(countFarOut);
});

test("DS-13.5 Show threads hides and shows the pins, and the tool shows them", async ({ page }) => {
  await openThreadsPreview(page);
  const countBefore = await pins(page).count();
  const showThreads = page.getByRole("button", { name: "Show threads", exact: true });
  await showThreads.click();
  await expect(pins(page)).toHaveCount(0);
  await page.keyboard.press("c");
  await expect(pins(page)).toHaveCount(countBefore);
  await expect(showThreads).toHaveAttribute("aria-pressed", "true");
});

test("DS-12.3 the bubble closes with Escape, its button and a click on the empty canvas", async ({
  page,
}) => {
  await openThreadsPreview(page);
  const pin = pinNamed(page, pinOnOrders);
  const empty = await emptyCanvasPoint(page);
  const ways: [name: string, close: () => Promise<void>][] = [
    ["Escape", () => page.keyboard.press("Escape")],
    ["its button", () => bubble(page).getByRole("button", { name: "Close" }).click()],
    ["the empty canvas", () => page.mouse.click(empty.x, empty.y)],
  ];
  for (const [name, close] of ways) {
    await pin.click();
    await expect(bubble(page), name).toBeVisible();
    await close();
    await expect(bubble(page), name).toHaveCount(0);
    await expect(pin, name).toBeFocused();
  }
});

for (const [width, height] of [
  [1600, 1000],
  [700, 900],
] as const) {
  test(`DS-12.3 the bubble stays whole and beside its pin at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openThreadsPreview(page);
    // The panels would lie over a narrow canvas.
    for (const name of ["Toggle the left panel", "Toggle the right panel"]) {
      const toggle = page.getByRole("button", { name });
      if ((await toggle.getAttribute("aria-pressed")) === "true") {
        await toggle.click();
      }
    }
    const pin = pinNamed(page, pinOnOrders);
    await pin.click();
    await expect(bubble(page)).toContainText("Then the reports have to convert it.");
    await expectBubbleBesidePin(page, pin, "when it opens");
    const canvasBox = await boxOf(canvas(page));
    await page.mouse.move(canvasBox.x + 20, canvasBox.y + canvasBox.height / 2);
    for (const [x, y] of [
      [120, 0],
      [-240, 60],
      [60, -160],
    ] as const) {
      await page.mouse.wheel(x, y);
      await page.waitForTimeout(100);
      await expectBubbleBesidePin(page, pin, `after a pan by ${x}, ${y}`);
    }
    for (const percent of [100, 50]) {
      await zoomTo(page, percent);
      await expect(bubble(page)).toBeVisible();
    }
  });
}

test("DS-12.3 in a window too narrow for the bubble the thread opens in the Threads tab", async ({
  page,
}) => {
  await openThreadsPreview(page);
  await pinNamed(page, pinOnOrders).click();
  await expect(bubble(page)).toBeVisible();
  await page.setViewportSize({ width: 330, height: 700 });
  await expect(bubble(page)).toHaveCount(0);
  await expect(threadsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(threadsPanel(page)).toContainText("Which time zone is placed_at in?");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-12.1 axe finds nothing in the pins, the bubble and the tab in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openThreadsPreview(page);
    await threadsTab(page).click();
    await expect(threadsPanel(page).locator("[data-discussion-row]").first()).toBeVisible();
    const pin = pinNamed(page, /^Thread by Shakib about table products/);
    await pin.click();
    await expect(bubble(page)).toContainText("Resolved by Shibbir");
    const { violations } = await new AxeBuilder({ page })
      .include('[data-editor-region="canvas"]')
      .include("#right-panel-threads")
      .analyze();
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  });
}
