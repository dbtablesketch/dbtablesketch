// Connecting and freeing the pins of canvas threads (DS-13.3), against the real binary: by dragging them
// and by Connect to and Disconnect, with the mouse, in the Tables list and with the keyboard alone. The
// page is a member of the shop's team, `request` is the team's owner.
import type { APIRequestContext, Page } from "@playwright/test";

import {
  boxOf,
  card,
  columnRowOnCanvas,
  emptyCanvasPoint,
  groupHeader,
  note,
} from "../e2e/canvas-behavior-pages";
import { tablesList } from "../e2e/columns-checks-pages";
import { grantLevel, shareShopWithMember, type Level } from "./access-steps";
import {
  bubble,
  bubbleButton,
  bubbleMessages,
  connectingLine,
  expectPinAt,
  holdPinOver,
  openPin,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  pointOfPin,
  selectTableBesidePin,
  startCanvasThreadThroughApi,
  storedCanvasThreads,
  threadMenuItem,
  threadsPanel,
} from "./canvas-thread-steps";
import { openWholeShop, orders, users } from "./discussed-shop";
import { discussionsAddress, resolveThroughApi } from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { openForMemberAndAdmin, screenPointOf, selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Who is in here?";
const free = { kind: "diagram" } as const;
const placeOnTable = { x: 60, y: 80 };
const freePlace = { x: 300, y: -60 };
const pinOnUsers = /about table users/;
const pinOnOrders = /about table orders/;
const freePin = /^Thread by Ada Admin on the canvas/;
const mark = (page: Page) => page.locator("[data-connecting-to]");

async function openShopWithThread(
  page: Page,
  request: APIRequestContext,
  {
    level = "comment",
    anchor = users,
  }: { level?: Level; anchor?: typeof users | typeof free } = {},
): Promise<{ memberId: string; threadId: string }> {
  const memberId = await shareShopWithMember(page, request, level);
  const pin = anchor.kind === "diagram" ? freePlace : placeOnTable;
  const threadId = await startCanvasThreadThroughApi(request, question, anchor, pin);
  await openWholeShop(page);
  return { memberId, threadId };
}

/** The place of the one pin as the server has it, to whole units. */
async function expectStored(
  request: APIRequestContext,
  anchor: { kind: string; id?: string },
  place: { x: number; y: number },
): Promise<void> {
  await expect.poll(async () => (await storedCanvasThreads(request))[0]?.anchor).toEqual(anchor);
  const { pin } = (await storedCanvasThreads(request))[0]!;
  // A pixel is more than two units when the whole shop is in view.
  expect(Math.abs(pin.x - place.x), "to the right").toBeLessThanOrEqual(4);
  expect(Math.abs(pin.y - place.y), "down").toBeLessThanOrEqual(4);
}

async function startConnecting(page: Page): Promise<void> {
  await threadMenuItem(page, "Connect to").click();
  await expect(connectingLine(page)).toContainText("Choose the table or group for this thread.");
  await expect(connectingLine(page).getByRole("button", { name: "Cancel" })).toBeFocused();
}

test("DS-13.3 a pin is connected by dropping it on a table, which is marked before it", async ({
  page,
  request,
}) => {
  const { threadId } = await openShopWithThread(page, request, { anchor: free });
  await openPin(page, freePin);
  const tableBefore = await boxOf(card(page, "orders"));
  const place = await screenPointOf(page, { x: 360 + 100, y: 70 + 60 });
  await holdPinOver(page, pinNamed(page, freePin), place);
  // A table goes before the group around it.
  await expect(mark(page)).toHaveCount(1);
  const [markBox, tableBox] = [await boxOf(mark(page)), await boxOf(card(page, "orders"))];
  expect(Math.abs(markBox.x - tableBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(markBox.width - tableBox.width)).toBeLessThanOrEqual(4);
  await expect(bubble(page)).toHaveAttribute("inert");
  await expectPinAt(pinNamed(page, freePin), place, "at the pointer");
  await page.mouse.up();

  await expect(mark(page)).toHaveCount(0);
  const pin = pinNamed(page, pinOnOrders);
  await expectPinAt(pin, place, "where it was dropped");
  await expectStored(request, orders, { x: 100, y: 60 });
  // The bubble that was open is there again, and says what the thread is about now.
  await expect(bubble(page)).not.toHaveAttribute("inert");
  await expect(bubble(page).getByRole("heading")).toHaveText(/orders/);
  // Neither the canvas nor the table went along, and nothing was selected.
  expect((await boxOf(card(page, "orders"))).x).toBeCloseTo(tableBefore.x, 0);
  await expect(page.locator(".svelte-flow__node.selected")).toHaveCount(0);

  await page.reload();
  await expect(pin).toBeVisible();
  expect((await storedCanvasThreads(request))[0]?.id).toBe(threadId);
});

test("DS-13.3 on the empty canvas and on a note a pin is free, and Escape puts it back", async ({
  page,
  request,
}) => {
  await openShopWithThread(page, request);
  const pin = pinNamed(page, pinOnUsers);
  const before = await pointOfPin(pin);
  const emptyPlace = await emptyCanvasPoint(page);

  await holdPinOver(page, pin, emptyPlace);
  await page.keyboard.press("Escape");
  await expectPinAt(pin, before, "after Escape");
  await page.mouse.up();
  // Letting go is no click on what is there.
  await expect(bubble(page)).toHaveCount(0);
  await expectPinAt(pin, before, "after it was let go");
  expect((await storedCanvasThreads(request))[0]?.anchor).toEqual(users);

  await holdPinOver(page, pin, emptyPlace);
  await expect(mark(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(pinNamed(page, freePin)).toBeVisible();
  await expect.poll(async () => (await storedCanvasThreads(request))[0]?.anchor).toEqual(free);

  const noteBox = await boxOf(note(page, "note-review-key"));
  const notePlace = { x: noteBox.x + 40, y: noteBox.y + 30 };
  await holdPinOver(page, pinNamed(page, freePin), notePlace);
  await expect(mark(page)).toHaveCount(0);
  await page.mouse.up();
  await expectPinAt(pinNamed(page, freePin), notePlace, "on the note");
  // A press that does not move still opens it.
  await openPin(page, freePin);
});

test("DS-13.3 a pin goes to a group between its tables, and a drop outside of the canvas does nothing", async ({
  page,
  request,
}) => {
  await openShopWithThread(page, request);
  const pin = pinNamed(page, pinOnUsers);
  const before = await pointOfPin(pin);
  await holdPinOver(page, pin, { x: before.x, y: 5 });
  await page.mouse.up();
  await expectPinAt(pin, before, "after a drop on the top bar");
  expect((await storedCanvasThreads(request))[0]?.anchor).toEqual(users);

  // Between orders and order_items.
  await holdPinOver(page, pin, await screenPointOf(page, { x: 640, y: 120 }));
  await expect(mark(page)).toHaveCount(1);
  await page.mouse.up();
  await expect(pinNamed(page, /about group Sales/)).toBeVisible();
  await expectStored(request, { kind: "group", id: "sales" }, { x: 300, y: 100 });
});

test("DS-13.3 moving a pin keeps messages, status and read marks, and Undo never moves it", async ({
  page,
  request,
}) => {
  const { threadId } = await openShopWithThread(page, request, { level: "edit" });
  await openPin(page, pinOnUsers);
  await expect(pinNamed(page, pinOnUsers)).toHaveAccessibleName(/no replies$/);
  await page.keyboard.press("Escape");
  await resolveThroughApi(request, threadId);
  await expect(pinNamed(page, pinOnUsers)).toHaveAccessibleName(/resolved/);
  // Something to undo, which is all that Undo does.
  await selectTable(page, "coupons");
  await page.keyboard.press("ArrowRight");
  const place = await screenPointOf(page, { x: 460, y: 130 });
  await holdPinOver(page, pinNamed(page, pinOnUsers), place);
  await page.mouse.up();
  await expect.poll(async () => (await storedCanvasThreads(request))[0]?.anchor).toEqual(orders);
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expectPinAt(pinNamed(page, pinOnOrders), place, "after Undo");
  await expect(pinNamed(page, pinOnOrders)).toHaveAccessibleName(/no replies, resolved$/);
  await openPin(page, pinOnOrders);
  await expect(bubbleMessages(page)).toHaveCount(1);
  expect((await storedCanvasThreads(request))[0]?.anchor).toEqual(orders);
});

test("DS-13.3 Connect to takes a click on a table, also on a column, and Disconnect leaves the pin there", async ({
  page,
  request,
}) => {
  await openShopWithThread(page, request);
  await openPin(page, pinOnUsers);
  await bubbleButton(page, "Thread actions").click();
  await startConnecting(page);
  await expect(bubble(page)).toHaveAttribute("inert");

  // A note and the empty canvas do nothing.
  await note(page, "note-review-key").click();
  const emptyPlace = await emptyCanvasPoint(page);
  await page.mouse.click(emptyPlace.x, emptyPlace.y);
  await expect(connectingLine(page)).toBeVisible();
  const row = await boxOf(columnRowOnCanvas(page, "orders", "orders.status"));
  const place = { x: row.x + row.width / 2, y: row.y + row.height / 2 };
  await page.mouse.click(place.x, place.y);
  await expect(connectingLine(page)).toHaveCount(0);
  await expect(page.getByText("The thread is connected to the table orders")).toBeVisible();
  await expectPinAt(pinNamed(page, pinOnOrders), place, "where the click was");
  await expect(bubble(page).getByRole("heading")).toHaveText(/orders/);
  await expect(bubbleButton(page, "Thread actions")).toBeFocused();
  await expect(page.locator(".svelte-flow__node.selected")).toHaveCount(0);

  await bubbleButton(page, "Thread actions").click();
  await threadMenuItem(page, "Disconnect").click();
  await expectPinAt(pinNamed(page, freePin), place, "where it was");
  await expect(bubble(page).getByRole("heading")).toHaveText("On the canvas");
  await expect.poll(async () => (await storedCanvasThreads(request))[0]?.anchor).toEqual(free);
  await bubbleButton(page, "Thread actions").click();
  await expect(page.getByRole("menuitem")).toHaveText(["Connect to"]);
});

test("DS-13.3 with the keyboard alone a pin is connected, put on a group and freed", async ({
  page,
  request,
}) => {
  await openShopWithThread(page, request);
  await pinNamed(page, pinOnUsers).focus();
  await page.keyboard.press("Enter");
  await expect(bubbleMessages(page).first()).toBeVisible();
  await bubbleButton(page, "Thread actions").focus();
  await page.keyboard.press("Enter");
  await expect(threadMenuItem(page, "Connect to")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(connectingLine(page).getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(connectingLine(page)).toHaveCount(0);
  await expect(bubbleButton(page, "Thread actions")).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(connectingLine(page)).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(groupHeader(page, "sales")).toBeFocused({ timeout: 200 });
  }).toPass();
  await page.keyboard.press("Enter");
  await expect(pinNamed(page, /about group Sales/)).toBeVisible();
  // At the top right corner, which is 600 units from the left one.
  await expectStored(request, { kind: "group", id: "sales" }, { x: 600, y: 0 });
  await expect(bubbleButton(page, "Thread actions")).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(threadMenuItem(page, "Disconnect")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(pinNamed(page, freePin)).toBeVisible();
  await expect.poll(async () => (await storedCanvasThreads(request))[0]?.anchor).toEqual(free);
});

test("DS-13.3 the tab has the same menu, a table is chosen in the Tables list, also after the old one was deleted", async ({
  page,
  request,
}) => {
  await openShopWithThread(page, request, { level: "edit" });
  await openThreadsTab(page);
  await selectTableBesidePin(page, "users");
  await page.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);
  await openThreadInTab(page, question);
  await expect(threadsPanel(page).getByRole("heading")).toHaveText("Deleted table users");
  await threadsPanel(page).getByRole("button", { name: "Thread actions" }).click();
  await startConnecting(page);
  await tablesList(page).locator('[data-list-table="orders"]').click();
  await expect(threadsPanel(page).getByRole("heading")).toHaveText(/orders/);
  await expectStored(request, orders, { x: 250, y: 0 });
  await expect(bubble(page)).toHaveCount(0);
  await expect(threadsPanel(page).getByRole("button", { name: "Thread actions" })).toBeFocused();
});

test("DS-13.3 a right-click on a pin opens its menu", async ({ page, request }) => {
  await openShopWithThread(page, request);
  await pinNamed(page, pinOnUsers).click({ button: "right" });
  await expect(page.getByRole("menuitem")).toHaveText(["Connect to", "Disconnect"]);
  await expect(bubble(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(bubble(page)).toBeVisible();
});

test("DS-13.3 a level that ends puts a held pin back, and with view none can be moved", async ({
  page,
  request,
}) => {
  const { memberId } = await openShopWithThread(page, request);
  const pin = pinNamed(page, pinOnUsers);
  const before = await pointOfPin(pin);
  const emptyPlace = await emptyCanvasPoint(page);
  await holdPinOver(page, pin, emptyPlace);
  await expectPinAt(pinNamed(page, /^Thread by Ada Admin/), emptyPlace, "at the pointer");
  await grantLevel(request, memberId, "view");
  await expect(page.getByText("You can no longer write here.")).toBeVisible();
  await expectPinAt(pin, before, "after the level ended");
  await page.mouse.up();

  await holdPinOver(page, pin, emptyPlace);
  await expectPinAt(pin, before, "with view");
  await page.mouse.up();
  expect((await storedCanvasThreads(request))[0]?.anchor).toEqual(users);
});

test("DS-13.3 a lost connection puts a held pin back and ends Connect to", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  await startCanvasThreadThroughApi(request, question, users, placeOnTable);
  const connection = await followLiveConnection(page);
  await openWholeShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const pin = pinNamed(page, pinOnUsers);
  const before = await pointOfPin(pin);
  await holdPinOver(page, pin, await emptyCanvasPoint(page));
  connection.loseNetwork();
  await expect(page.getByText("The connection was lost. The thread stays")).toBeVisible();
  await expectPinAt(pin, before, "after the connection was lost");
  await page.mouse.up();
});

test("DS-13.3 a pin that the server refuses goes back", async ({ page, request }) => {
  await openShopWithThread(page, request);
  const pin = pinNamed(page, pinOnUsers);
  const before = await pointOfPin(pin);
  await page.route(`**${discussionsAddress}/*/anchor`, (route) =>
    route.fulfill({
      status: 422,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "anchor_not_found", message: "No such object." } }),
    }),
  );
  await holdPinOver(page, pin, await screenPointOf(page, { x: 460, y: 130 }));
  await page.mouse.up();
  await expect(
    page.getByText("The saved diagram does not have the table orders. The thread stays"),
  ).toBeVisible();
  await expectPinAt(pin, before, "after the refusal");
});

test("DS-13.3 somebody else sees where a pin was put", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "comment");
  await Promise.all([page, adminPage].map((reader) => reader.keyboard.press("Shift+1")));
  await startCanvasThreadThroughApi(request, question, users, placeOnTable);
  await expect(pinNamed(adminPage, pinOnUsers)).toBeVisible();
  const place = { x: 460, y: 130 };
  await holdPinOver(page, pinNamed(page, pinOnUsers), await screenPointOf(page, place));
  await page.mouse.up();
  await expect(pinNamed(page, pinOnOrders)).toBeVisible();
  await expectPinAt(
    pinNamed(adminPage, pinOnOrders),
    await screenPointOf(adminPage, place),
    "for the other person",
  );
  await adminPage.context().close();
});
