// Many pins on one canvas (DS-13.4), against the real binary: resolved ones, and those that would cover
// each other. The page is a member of the shop's team, `request` is the team's owner.
import type { APIRequestContext, Page } from "@playwright/test";

import { boxOf } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import {
  bubble,
  bubbleButton,
  bubbleMessage,
  bubbleReply,
  openPin,
  pinNamed,
  pins,
  pointOfPin,
  startCanvasThreadThroughApi,
} from "./canvas-thread-steps";
import { storeOnlineShop } from "./diagram-steps";
import { openWholeShop, orders, users } from "./discussed-shop";
import { areMeeting, badgeOf, badges, zoomTo } from "./discussion-badge-steps";
import { resolveThroughApi, startDiscussionThroughApi } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const free = { kind: "diagram" } as const;
const freeSpot = { x: 300, y: -60 };
const pinOnOrders = /about table orders/;
const gatheredPin = /^2 threads here/;

/** Two threads that are apart at 100% and would cover each other with the whole shop in view. */
async function openWithTwoClosePins(page: Page, request: APIRequestContext): Promise<void> {
  await shareShopWithMember(page, request, "comment");
  await startCanvasThreadThroughApi(request, "Why two totals?", orders, { x: 60, y: 80 });
  await startCanvasThreadThroughApi(request, "Returns too?", orders, { x: 100, y: 84 });
  await openWholeShop(page);
}

test("DS-13.4 a pin has the same size on the screen at every zoom", async ({ page, request }) => {
  await shareShopWithMember(page, request, "comment");
  // About in the middle of the shop, so it is in view at every zoom.
  await startCanvasThreadThroughApi(request, "What goes here?", free, { x: 600, y: 400 });
  await openWholeShop(page);
  for (const percent of [100, 50, 25]) {
    await zoomTo(page, percent);
    const { width, height } = await boxOf(pins(page));
    expect(width, `at ${percent}%`).toBeCloseTo(28, 0);
    expect(height, `at ${percent}%`).toBeCloseTo(34, 0);
  }
});

test("DS-13.4 the pin of a resolved thread is faded and opens, and is whole again after Reopen and an answer", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startCanvasThreadThroughApi(request, "Why two totals?", orders, {
    x: 60,
    y: 80,
  });
  await openWholeShop(page);
  const pin = pinNamed(page, pinOnOrders);
  const fill = () =>
    pin
      .locator("path")
      .last()
      .evaluate((path) => getComputedStyle(path).fill);
  const wholeFill = await fill();
  await resolveThroughApi(request, threadId);
  await expect(pin).toHaveAccessibleName(/, resolved/);
  await expect(pin.locator("[data-resolved-sign]")).toHaveCount(1);
  expect(await fill()).not.toBe(wholeFill);

  await openPin(page, pinOnOrders);
  await expect(bubbleMessage(page, "Why two totals?")).toBeVisible();
  await bubbleButton(page, "Reopen").click();
  await expect(pin).not.toHaveAccessibleName(/resolved/);
  await expect(pin.locator("[data-resolved-sign]")).toHaveCount(0);
  expect(await fill()).toBe(wholeFill);

  await resolveThroughApi(request, threadId);
  await expect(pin).toHaveAccessibleName(/, resolved/);
  await bubbleReply(page).fill("One is a copy.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(pin).toHaveAccessibleName("Thread by Ada Admin about table orders, 1 reply");
});

test("DS-13.4 pins that would cover each other are one with the number of open threads", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await openWholeShop(page);
  // What is there at the first look would count as read.
  await startCanvasThreadThroughApi(request, "Why two totals?", orders, { x: 60, y: 80 });
  await startCanvasThreadThroughApi(request, "Returns too?", orders, { x: 100, y: 84 });
  const settled = await startCanvasThreadThroughApi(request, "Settled", orders, { x: 80, y: 90 });
  await resolveThroughApi(request, settled);
  await startCanvasThreadThroughApi(request, "Who is in here?", users, { x: 60, y: 80 });
  const gathered = pinNamed(page, "3 threads here, 2 open, unread");
  await expect(pins(page)).toHaveCount(2);
  await expect(gathered).toHaveText("2");
  await expect(gathered.locator("[data-unread-dot]")).toHaveCount(1);
  // Panning gathers no others.
  await page.mouse.move(1000, 600);
  await page.mouse.wheel(90, 60);
  await expect(gathered).toBeVisible();
  await expect(pins(page)).toHaveCount(2);

  for (const percent of [100, 50, 25]) {
    await zoomTo(page, percent);
    const boxes = await Promise.all((await pins(page).all()).map((pin) => boxOf(pin)));
    // A pixel for what is rounded.
    const smaller = boxes.map((box) => ({ ...box, width: box.width - 1, height: box.height - 1 }));
    const covering = smaller.filter((box, position) =>
      smaller.slice(position + 1).some((other) => areMeeting(box, other)),
    );
    expect(covering, `at ${percent}%`).toEqual([]);
  }
});

for (const way of ["a click", "Enter"] as const) {
  test(`DS-13.4 ${way} on gathered pins zooms in until they part`, async ({ page, request }) => {
    await openWithTwoClosePins(page, request);
    const gathered = pinNamed(page, gatheredPin);
    await expect(pins(page)).toHaveCount(1);
    if (way === "a click") {
      await gathered.click();
    } else {
      await gathered.focus();
      await page.keyboard.press("Enter");
    }
    await expect(pins(page)).toHaveCount(2);
    await expect(gathered).toHaveCount(0);
    await expect(bubble(page)).toHaveCount(0);
    for (const pin of await pins(page).all()) {
      await expect(pin).toBeInViewport({ ratio: 1 });
    }
    // The first one has the focus on, so the next Enter opens it.
    if (way === "Enter") {
      await expect(pins(page).first()).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(bubbleMessage(page, "Why two totals?")).toBeVisible();
    }
  });
}

test("DS-13.4 threads at one spot are listed, by a click and by Enter", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await startCanvasThreadThroughApi(request, "Returns go here.", free, freeSpot);
  await startCanvasThreadThroughApi(request, "Refunds too.", free, freeSpot);
  await openWholeShop(page);
  const gathered = pinNamed(page, gatheredPin);
  const before = await pointOfPin(gathered);
  await gathered.click();
  await expect(bubble(page).locator("[data-gathered-thread]")).toHaveCount(2);
  // The canvas stays as it is.
  expect((await pointOfPin(gathered)).x).toBeCloseTo(before.x, 0);
  await page.keyboard.press("Escape");
  await expect(gathered).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(bubble(page).locator("[data-gathered-thread]")).toHaveCount(2);
});

test("DS-13.4 a badge makes room for a pin", async ({ page }) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Which currency?", orders);
  await openWholeShop(page);
  const badge = badgeOf(page, "orders");
  await zoomTo(page, 50);
  const zoom = 0.5;
  const placeBefore = await boxOf(badge);
  const { x, y } = await boxOf(page.locator('[data-table-node="orders"]'));
  // Its point is a little below the badge, so the pin is over the badge's place.
  const pin = {
    x: Math.max(0, (placeBefore.x + placeBefore.width / 2 - x) / zoom),
    y: Math.max(0, (placeBefore.y + placeBefore.height - y + 4) / zoom),
  };
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, pin);
  await page.reload();
  await expect(pinNamed(page, pinOnOrders)).toBeVisible();
  await expect(badges(page)).toHaveCount(1);
  await expect
    .poll(async () => areMeeting(await boxOf(badge), await boxOf(pinNamed(page, pinOnOrders))))
    .toBe(false);
});
