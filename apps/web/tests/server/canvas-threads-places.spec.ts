// Where the pins of canvas threads are while the diagram changes (DS-13.1, DS-13.2), against the real
// binary: a connected pin goes with its table or group, and stays on its spot once that is deleted.
import type { Locator, Page } from "@playwright/test";

import { boxOf, card, groupHeaderPoint, groupRegion } from "../e2e/canvas-behavior-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  openHistoryTab,
  tagCurrentFirst,
  tagVersion,
} from "../e2e/version-pages";
import {
  bubble,
  bubbleMessage,
  bubbleReply,
  expectPinAt,
  expectPinInMiddle,
  openPin,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  pointOfPin,
  startCanvasThreadThroughApi,
  storedCanvasThreads,
  threadsPanel,
} from "./canvas-thread-steps";
import { onlineShopText, storeOnlineShop } from "./diagram-steps";
import {
  openWholeShop,
  orders,
  replaceShop,
  sales,
  shopWithoutThem,
  users,
} from "./discussed-shop";
import { openForMemberAndAdmin, selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const free = { kind: "diagram" } as const;
const placeOnTable = { x: 60, y: 80 };
const pinOnOrders = /about table orders/;
const pinOnUsers = /about table users/;
const pinOfDeletedUsers = /about deleted table users/;
const freePin = /^Thread by Ada Admin on the canvas/;

/** From the corner of a table or a group to the point of the pin, in pixels. */
async function distanceFrom(object: Locator, pin: Locator) {
  const [corner, point] = [await boxOf(object), await pointOfPin(pin)];
  return { x: point.x - corner.x, y: point.y - corner.y };
}

async function expectStillOn(
  object: Locator,
  pin: Locator,
  distance: { x: number; y: number },
  where: string,
) {
  await expect
    .poll(
      async () => {
        const now = await distanceFrom(object, pin);
        return Math.max(Math.abs(now.x - distance.x), Math.abs(now.y - distance.y));
      },
      { message: where },
    )
    .toBeLessThanOrEqual(2);
}

async function deleteUsers(page: Page): Promise<void> {
  await selectTable(page, "users");
  await page.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);
}

test("DS-13.1 a connected pin goes with its table, also while that is dragged, and a free one stays", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(page.request, "Returns go here.", free, { x: 300, y: -60 });
  await openWholeShop(page);
  const pin = pinNamed(page, pinOnOrders);
  const distance = await distanceFrom(card(page, "orders"), pin);
  const freePlace = await pointOfPin(pinNamed(page, freePin));

  const { x, y } = await boxOf(card(page, "orders"));
  await page.mouse.move(x + 40, y + 2);
  await page.mouse.down();
  await page.mouse.move(x + 70, y - 100, { steps: 6 });
  await expect.poll(async () => (await boxOf(card(page, "orders"))).y).toBeLessThan(y - 60);
  await expectStillOn(card(page, "orders"), pin, distance, "while the table is dragged");
  await page.mouse.up();
  await expectStillOn(card(page, "orders"), pin, distance, "after the drag");

  await page.keyboard.press("ControlOrMeta+z");
  await expect
    .poll(async () => Math.abs((await boxOf(card(page, "orders"))).y - y))
    .toBeLessThan(2);
  await expectStillOn(card(page, "orders"), pin, distance, "after Undo");
  await expectPinAt(pinNamed(page, freePin), freePlace, "the free pin");
});

test("DS-13.1 pins go with a dragged group, and with auto layout", async ({ page }) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(page.request, "One group?", sales, { x: 200, y: 12 });
  await startCanvasThreadThroughApi(page.request, "Returns go here.", free, { x: 300, y: -60 });
  await openWholeShop(page);
  const [tablePin, groupPin] = [pinNamed(page, pinOnOrders), pinNamed(page, /about group Sales/)];
  const [table, group] = [card(page, "orders"), groupRegion(page, "sales")];
  const onTable = await distanceFrom(table, tablePin);
  const onGroup = await distanceFrom(group, groupPin);
  const before = await boxOf(table);

  const headerPlace = await groupHeaderPoint(page, "sales");
  await page.mouse.move(headerPlace.x, headerPlace.y);
  await page.mouse.down();
  await page.mouse.move(headerPlace.x + 40, headerPlace.y - 90, { steps: 6 });
  await expect.poll(async () => (await boxOf(table)).y).toBeLessThan(before.y - 50);
  await expectStillOn(table, tablePin, onTable, "the table while its group is dragged");
  await expectStillOn(group, groupPin, onGroup, "the group while it is dragged");
  await page.mouse.up();

  await page.getByRole("button", { name: "More canvas options" }).click();
  await page.getByRole("menuitem", { name: /^Reset all positions/ }).click();
  await page
    .getByRole("dialog", { name: "Are you sure you want to reset all positions?" })
    .getByRole("button", { name: "Reset all positions", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.keyboard.press("Shift+1");
  // The zoom can be another one, so the distance is compared with the width of the table.
  const partOfTable = async () => {
    const { width } = await boxOf(table);
    return (await distanceFrom(table, tablePin)).x / width;
  };
  await expect
    .poll(async () => Math.abs((await partOfTable()) - onTable.x / before.width))
    .toBeLessThan(0.03);
  const freePlaceStored = (await storedCanvasThreads(page.request)).find(
    ({ anchor }) => anchor.kind === "diagram",
  );
  expect(freePlaceStored?.pin).toEqual({ x: 300, y: -60 });
});

test("DS-13.1 on a collapsed table the pin is at the nearest edge, and back at its place after it", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, { x: 60, y: 110 });
  await openWholeShop(page);
  const table = card(page, "orders");
  const pin = pinNamed(page, pinOnOrders);
  const distance = await distanceFrom(table, pin);
  await table.hover({ position: { x: 90, y: 20 } });
  await table.locator("[data-collapse-toggle]").click();
  await expect(table.locator("[data-column-row]")).toHaveCount(0);
  await expect
    .poll(async () => {
      const { height } = await boxOf(table);
      return Math.abs((await distanceFrom(table, pin)).y - height);
    })
    .toBeLessThanOrEqual(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(table.locator("[data-column-row]").first()).toBeVisible();
  await expectStillOn(table, pin, distance, "at its place again");
});

test("DS-13.1 DS-13.2 a table that somebody else moves takes the pin along, and leaves it when they delete it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "comment");
  await Promise.all([page, adminPage].map((reader) => reader.keyboard.press("Shift+1")));
  await startCanvasThreadThroughApi(request, "Who is in here?", users, placeOnTable);
  const pin = pinNamed(page, pinOnUsers);
  await expect(pin).toBeVisible();
  const distance = await distanceFrom(card(page, "users"), pin);
  const { y } = await boxOf(card(page, "users"));

  const place = await boxOf(card(adminPage, "users"));
  await adminPage.mouse.move(place.x + 40, place.y + 2);
  await adminPage.mouse.down();
  await adminPage.mouse.move(place.x + 40, place.y - 100, { steps: 6 });
  await adminPage.mouse.up();
  await expect.poll(async () => (await boxOf(card(page, "users"))).y).toBeLessThan(y - 60);
  await expectStillOn(card(page, "users"), pin, distance, "after somebody else's move");

  await openPin(page, pinOnUsers);
  const [placeHere, placeThere] = [
    await pointOfPin(pin),
    await pointOfPin(pinNamed(adminPage, pinOnUsers)),
  ];
  const distanceThere = await distanceFrom(
    card(adminPage, "users"),
    pinNamed(adminPage, pinOnUsers),
  );
  await deleteUsers(adminPage);
  await expect(card(page, "users")).toHaveCount(0);
  await expectPinAt(pinNamed(page, pinOfDeletedUsers), placeHere, "for who reads it");
  await expectPinAt(pinNamed(adminPage, pinOfDeletedUsers), placeThere, "for who deleted it");
  await expect(bubble(page).getByRole("heading")).toHaveText("Deleted table users");
  await expect(bubbleMessage(page, "Who is in here?")).toBeVisible();
  await bubbleReply(page).fill("Nobody any more.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessage(page, "Nobody any more.")).toBeVisible();
  await page.keyboard.press("Escape");

  // Also where the server says it was.
  await page.reload();
  await page.keyboard.press("Shift+1");
  await openThreadsTab(page);
  await openThreadInTab(page, "Who is in here?");
  await threadsPanel(page).getByRole("button", { name: "Show on canvas" }).click();
  await expectPinInMiddle(page, pinNamed(page, pinOfDeletedUsers));

  await adminPage.keyboard.press("ControlOrMeta+z");
  await expect(card(page, "users")).toHaveCount(1);
  await expectStillOn(
    card(adminPage, "users"),
    pinNamed(adminPage, pinOnUsers),
    distanceThere,
    "connected again",
  );
  await expect(pinNamed(page, pinOnUsers)).toBeVisible();
  await adminPage.context().close();
});

test("DS-13.2 Undo connects the pin again and Redo leaves it, unless it was moved meanwhile", async ({
  page,
}) => {
  await storeOnlineShop(page);
  const threadId = await startCanvasThreadThroughApi(
    page.request,
    "Who is in here?",
    users,
    placeOnTable,
  );
  await openWholeShop(page);
  const place = await pointOfPin(pinNamed(page, pinOnUsers));
  await deleteUsers(page);
  await expectPinAt(pinNamed(page, pinOfDeletedUsers), place, "deleted");
  await page.keyboard.press("ControlOrMeta+z");
  await expectPinAt(pinNamed(page, pinOnUsers), place, "after Undo");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expectPinAt(pinNamed(page, pinOfDeletedUsers), place, "after Redo");

  // Freed while the table is gone, it does not go back to it.
  const freed = await page.request.put(
    `/api/diagrams/${(JSON.parse(onlineShopText) as { id: string }).id}/discussions/${threadId}/anchor`,
    { data: { anchor: free, pin: { x: 100, y: 150 } } },
  );
  expect(freed.status()).toBe(200);
  await expect(pinNamed(page, freePin)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page, "users")).toHaveCount(1);
  await expect(pinNamed(page, freePin)).toBeVisible();
  await expect(pinNamed(page, pinOnUsers)).toHaveCount(0);
});

test("DS-13.2 a restored version connects the pin again, or leaves it where it is", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Who is in here?", users, placeOnTable);
  await openWholeShop(page);
  await tagVersion(page, "With users");
  const place = await pointOfPin(pinNamed(page, pinOnUsers));
  await deleteUsers(page);
  await tagVersion(page, "Without users");
  for (const [versionName, name] of [
    ["With users", pinOnUsers],
    ["Without users", pinOfDeletedUsers],
  ] as const) {
    await openHistoryTab(page);
    await askToRestoreVersion(page, versionName);
    await tagCurrentFirst(page).uncheck();
    await confirmRestore(page, versionName).click();
    await expect(pinNamed(page, name)).toBeVisible();
    await expectPinAt(pinNamed(page, name), place, versionName);
  }
});

test("DS-13.2 the pin of a group that a saved file lacks stays, and is connected with the next one", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "One group?", sales, { x: 200, y: 12 });
  await openWholeShop(page);
  const place = await pointOfPin(pinNamed(page, /about group Sales/));
  await replaceShop(page, shopWithoutThem());
  await expectPinAt(pinNamed(page, /about deleted group Sales/), place, "without the group");
  await replaceShop(page, onlineShopText);
  await expectPinAt(pinNamed(page, /about group Sales/), place, "with it again");
});
