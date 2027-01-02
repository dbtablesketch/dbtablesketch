// Putting a thread on the editor's canvas (DS-11) against the real binary: with the pointer, by keyboard
// alone, and what each level may do. The design preview has the same steps in
// canvas-threads-preview.spec.ts.
import type { Page } from "@playwright/test";

import {
  boxOf,
  card,
  emptyCanvasPoint,
  exposedLinePoint,
  groupHeaderPoint,
  note,
} from "../e2e/canvas-behavior-pages";
import { selectedTableNode } from "../e2e/code-mode-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import {
  aimedPin,
  bubble,
  canvas,
  newPin,
  newThreadField,
  pinNamed,
  pins,
  rightPanel,
  selectTool,
  startCanvasThreadThroughApi,
  storedCanvasThreads,
  threadTool,
} from "./canvas-thread-steps";
import { openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { openWholeShop } from "./discussed-shop";
import { followLiveConnection } from "./live-steps";
import { openForGuest, openForMemberAndAdmin, screenPointOf, selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const undoButton = (page: Page) =>
  page.getByRole("toolbar", { name: "Canvas controls" }).getByRole("button", { name: "Undo" });
const sendButton = (page: Page) => bubble(page).getByRole("button", { name: "Send" });

async function chooseTool(page: Page): Promise<void> {
  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
}

/** Whether the command palette has the tool. */
async function expectInPalette(page: Page, optionCount: number): Promise<void> {
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("Thread");
  await expect(page.getByRole("option", { name: /^Thread\b/ })).toHaveCount(optionCount);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("combobox")).toHaveCount(0);
}

/** In diagram units with the whole shop in view, at 45%: a browser tells a click in whole pixels. */
const oneScreenPixel = 2.5;
/** A place on a table, from its corner in diagram units. */
const placeOnUsers = { x: 50, y: 60 };
/** The corner of `users` in the shop. */
const usersCorner = { x: 40, y: 70 };
const pointOnUsers = (page: Page) =>
  screenPointOf(page, { x: usersCorner.x + placeOnUsers.x, y: usersCorner.y + placeOnUsers.y });

test("DS-11.1 the toolbar, C and the command palette choose the Thread tool, with a cursor of its own", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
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

  await chooseTool(page);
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

test("DS-11.1 a click puts a pin with an empty field, and only Send asks the server", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  const askedAddresses: string[] = [];
  page.on("request", (sent) => {
    const { pathname } = new URL(sent.url());
    // The summary is read when the diagram opens, and that can still be on its way.
    if (pathname.includes("/discussions") && !pathname.endsWith("/summary")) {
      askedAddresses.push(`${sent.method()} ${pathname}`);
    }
  });
  await chooseTool(page);
  const spot = await pointOnUsers(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(newPin(page)).toBeVisible();
  await expect(newThreadField(page)).toBeFocused();
  await expect(newThreadField(page)).toHaveValue("");
  await expect(bubble(page).locator("[data-discussed-object=table]")).toContainText("users");
  await expect(selectedTableNode(page)).toHaveCount(0);
  await page.keyboard.type("Do users have a time zone?");
  expect(askedAddresses).toEqual([]);

  await sendButton(page).click();
  await expect(newPin(page)).toHaveCount(0);
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");
  expect(askedAddresses[0]).toMatch(/^POST /);
  const pin = pinNamed(page, "Thread by Ada Admin about table users, no replies");
  await expect(pin).toBeVisible();
  // Its point is where the click was, which a browser tells in whole pixels.
  const pinBox = await boxOf(pin);
  expect(Math.abs(pinBox.x + pinBox.width / 2 - spot.x)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(pinBox.y + pinBox.height - spot.y)).toBeLessThanOrEqual(1.5);

  const [stored, ...others] = await storedCanvasThreads(page.request);
  expect(others).toEqual([]);
  expect(stored?.anchor).toEqual({ kind: "table", id: "users" });
  expect(Math.abs(stored!.pin.x - placeOnUsers.x)).toBeLessThanOrEqual(oneScreenPixel);
  expect(Math.abs(stored!.pin.y - placeOnUsers.y)).toBeLessThanOrEqual(oneScreenPixel);
  await expect(undoButton(page)).toBeDisabled();
  await page.reload();
  await expect(pin).toBeVisible();
});

test("DS-11.1 Escape and a click elsewhere take an empty pin away, and typed text is kept and asked about", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  const spot = await emptyCanvasPoint(page);
  await chooseTool(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(newPin(page)).toHaveCount(0);
  await expect(bubble(page)).toHaveCount(0);
  await expect(canvas(page)).toBeFocused();
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");

  const elsewhere = await pointOnUsers(page);
  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  await page.mouse.click(elsewhere.x, elsewhere.y);
  await expect(newPin(page)).toHaveCount(0);

  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.type("Half a thought");
  await page.mouse.click(elsewhere.x, elsewhere.y);
  await expect(newThreadField(page)).toHaveValue("Half a thought");
  await expect(newThreadField(page)).toBeFocused();
  await bubble(page).getByRole("button", { name: "Close" }).click();
  await expect(newPin(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const question = page.getByRole("dialog", { name: "Leave without sending?" });
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(question).toHaveCount(0);
  await page.mouse.click(spot.x, spot.y);
  await expect(newThreadField(page)).toHaveValue("Half a thought");
  expect(await storedCanvasThreads(page.request)).toEqual([]);
});

test("DS-11.1 a thread that was not stored keeps its text, and goes out with Try again", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  await chooseTool(page);
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await newThreadField(page).fill("Returns go here");
  await page.route("**/discussions", (route) => route.abort());
  await sendButton(page).click();
  await expect(bubble(page).getByRole("alert")).not.toBeEmpty();
  await expect(newThreadField(page)).toHaveValue("Returns go here");
  await expect(newPin(page)).toBeVisible();

  await page.unroute("**/discussions");
  await bubble(page).getByRole("button", { name: "Try again" }).click();
  await expect(pinNamed(page, "Thread by Ada Admin on the canvas, no replies")).toBeVisible();
  await expect(newPin(page)).toHaveCount(0);
});

test("DS-11.2 a pin is connected to a table or a group, and free on a note and the empty canvas", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  const noteBox = await boxOf(note(page, "note-ungrouped"));
  const row = await boxOf(card(page, "orders").locator("[data-column-row]").nth(1));
  const places: [where: string, point: { x: number; y: number }, kind: string, name: string][] = [
    ["a table", await pointOnUsers(page), "table", "users"],
    [
      "a column of a table",
      { x: row.x + row.width / 2, y: row.y + row.height / 2 },
      "table",
      "orders",
    ],
    ["the name of a group", await groupHeaderPoint(page, "catalog"), "group", "Catalog"],
    // Between two of its tables.
    ["the ground of a group", await screenPointOf(page, { x: 640, y: 420 }), "group", "Catalog"],
    ["a line", await exposedLinePoint(page, "user_profiles.user_id->users.id"), "", ""],
    [
      "a note",
      { x: noteBox.x + noteBox.width / 2, y: noteBox.y + noteBox.height / 2 },
      "diagram",
      "On the canvas",
    ],
    ["the empty canvas", await emptyCanvasPoint(page), "diagram", "On the canvas"],
  ];
  await chooseTool(page);
  for (const [where, point, kind, name] of places) {
    await page.mouse.click(point.x, point.y);
    await expect(newThreadField(page), where).toBeFocused();
    if (kind !== "") {
      await expect(bubble(page).locator(`[data-discussed-object=${kind}]`), where).toContainText(
        name,
      );
    }
    // Nothing else came of the click.
    await expect(selectedTableNode(page), where).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(newPin(page), where).toHaveCount(0);
  }
  await expect(undoButton(page)).toBeDisabled();
});

test("DS-11.2 with the tool a drag pans, also from a table, and nothing is moved or edited", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  const dot = card(page, "users").locator(".column-dot").first();
  await card(page, "users").hover();
  await expect(dot).toHaveCSS("visibility", "visible");
  await chooseTool(page);
  await expect(dot).toHaveCSS("visibility", "hidden");

  for (const [where, point] of [
    ["a table", await pointOnUsers(page)],
    ["a group", await groupHeaderPoint(page, "catalog")],
    ["the empty canvas", await emptyCanvasPoint(page)],
  ] as const) {
    const [usersBefore, ordersBefore] = [
      await boxOf(card(page, "users")),
      await boxOf(card(page, "orders")),
    ];
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.move(point.x + 60, point.y + 40, { steps: 5 });
    await page.mouse.up();
    await expect
      .poll(async () => Math.round((await boxOf(card(page, "users"))).x - usersBefore.x), where)
      .toBe(60);
    // Everything went along.
    expect(Math.round((await boxOf(card(page, "orders"))).x - ordersBefore.x), where).toBe(60);
    await expect(newPin(page), where).toHaveCount(0);
    await page.mouse.move(point.x + 60, point.y + 40);
    await page.mouse.down();
    await page.mouse.move(point.x, point.y, { steps: 5 });
    await page.mouse.up();
  }

  // A double-click would open the column, or make a table.
  const spot = await emptyCanvasPoint(page);
  await page.mouse.dblclick(spot.x, spot.y);
  await expect(newThreadField(page)).toBeFocused();
  await expect(page.getByTestId("status-bar")).toContainText("17 tables");
  await page.keyboard.press("Escape");
  await page.mouse.click(spot.x, spot.y, { button: "right" });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(selectedTableNode(page)).toHaveCount(0);
  await expect(undoButton(page)).toBeDisabled();
});

test("DS-05.5 DS-11.2 a pin whose table somebody else deletes goes out as a free one on its spot", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "comment");
  await page.keyboard.press("Shift+1");
  await chooseTool(page);
  const spot = await pointOnUsers(page);
  await page.mouse.click(spot.x, spot.y);
  await newThreadField(page).fill("Who is in here?");
  await selectTable(adminPage, "users");
  await adminPage.keyboard.press("Delete");
  await expect(bubble(page).locator("[data-discussed-object]")).toHaveText("Deleted table users");
  await sendButton(page).click();
  await expect(bubble(page).locator("[data-discussion-offer]")).toContainText(
    "Ada Admin deleted the table users. Discuss the whole diagram?",
  );
  await expect(newThreadField(page)).toHaveValue("Who is in here?");
  await bubble(page).getByRole("button", { name: "Discuss the whole diagram" }).click();
  await expect(pinNamed(page, "Thread by Bea Member on the canvas, no replies")).toBeVisible();
  const [stored] = await storedCanvasThreads(request);
  expect(stored?.anchor).toEqual({ kind: "diagram" });
  expect(Math.abs(stored!.pin.x - usersCorner.x - placeOnUsers.x)).toBeLessThanOrEqual(
    oneScreenPixel,
  );
  expect(Math.abs(stored!.pin.y - usersCorner.y - placeOnUsers.y)).toBeLessThanOrEqual(
    oneScreenPixel,
  );
  await adminPage.context().close();
});

test("DS-11.4 with view the pins are seen and no tool is offered, and a level that changes brings and takes it", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "view");
  await startCanvasThreadThroughApi(
    request,
    "Why two totals?",
    { kind: "table", id: "orders" },
    { x: 60, y: 80 },
  );
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const pin = pinNamed(page, /^Thread by Ada Admin about table orders, no replies/);
  await expect(pin).toBeVisible();
  await expect(threadTool(page)).toHaveCount(0);
  await page.keyboard.press("c");
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");
  await expectInPalette(page, 0);

  await grantLevel(request, memberId, "comment");
  await expect(threadTool(page)).toBeVisible();
  await expectInPalette(page, 1);
  await chooseTool(page);
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await newThreadField(page).fill("One is a copy.");

  await grantLevel(request, memberId, "view");
  await expect(threadTool(page)).toHaveCount(0);
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");
  await expect(newThreadField(page)).toHaveCount(0);
  await expect(bubble(page)).toContainText(
    "You can read threads here. Ask for comment access to write.",
  );
  await expect(bubble(page).locator("[data-unsent-text]")).toContainText("One is a copy.");

  await grantLevel(request, memberId, "edit");
  await expect(newThreadField(page)).toHaveValue("One is a copy.");
  await sendButton(page).click();
  await expect(pinNamed(page, "Thread by Bea Member on the canvas, no replies")).toBeVisible();
  await expect(pins(page)).toHaveCount(2);
});

test("DS-11.4 a guest with comment starts a thread", async ({ page, request, browser, server }) => {
  await shareShopWithMember(page, request, "view");
  const guestPage = await openForGuest({ page, request, browser, server });
  await chooseTool(guestPage);
  const spot = await emptyCanvasPoint(guestPage);
  await guestPage.mouse.click(spot.x, spot.y);
  await newThreadField(guestPage).fill("Is this one mine?");
  await sendButton(guestPage).click();
  await expect(
    pinNamed(guestPage, "Thread by Cleo Example on the canvas, no replies"),
  ).toBeVisible();
  expect(await storedCanvasThreads(request)).toHaveLength(1);
  await guestPage.context().close();
});

test("DS-11.5 by keyboard a pin goes on the selected table, moved there with the arrow keys", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  await selectTable(page, "users");
  await expect(selectedTableNode(page)).toHaveAttribute("data-id", "users");
  const tableBefore = await boxOf(card(page, "users"));
  await chooseTool(page);
  await expect(aimedPin(page)).toBeVisible();
  const announced = page.locator("p[aria-live=polite]");
  await expect(announced).toContainText("Thread tool. The pin is on table users.");
  const firstBox = await boxOf(aimedPin(page).locator("[data-thread-pin]"));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  await expect
    .poll(async () => (await boxOf(aimedPin(page).locator("[data-thread-pin]"))).x - firstBox.x)
    .toBeGreaterThan(5);

  await page.keyboard.press("Enter");
  await expect(aimedPin(page)).toHaveCount(0);
  await expect(newThreadField(page)).toBeFocused();
  await expect(newThreadField(page)).toHaveValue("");
  await page.keyboard.type("Who is in here?");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(pinNamed(page, "Thread by Ada Admin about table users, no replies")).toBeVisible();
  const [stored] = await storedCanvasThreads(page.request);
  expect(stored?.anchor).toEqual({ kind: "table", id: "users" });
  // It began in the middle of the table's name.
  expect(stored!.pin.x).toBeGreaterThan(125);
  expect(stored!.pin.y).toBeGreaterThan(20);
  // The arrow keys moved the pin alone.
  expect(await boxOf(card(page, "users"))).toEqual(tableBefore);
  await expect(undoButton(page)).toBeDisabled();
});

test("DS-11.5 by keyboard without a selection the pin is in the middle of the view, and Escape goes back step by step", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  await chooseTool(page);
  await expect(aimedPin(page)).toBeVisible();
  const [pinBox, canvasBox] = [
    await boxOf(aimedPin(page).locator("[data-thread-pin]")),
    await boxOf(canvas(page)),
  ];
  expect(
    Math.abs(pinBox.x + pinBox.width / 2 - (canvasBox.x + canvasBox.width / 2)),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(pinBox.y + pinBox.height - (canvasBox.y + canvasBox.height / 2)),
  ).toBeLessThanOrEqual(1);

  await page.keyboard.press("Enter");
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(newPin(page)).toHaveCount(0);
  await expect(canvas(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(selectTool(page)).toHaveAttribute("aria-pressed", "true");
  // The panel was in no part of it.
  await expect(rightPanel(page).getByRole("tab", { selected: true })).toHaveText(/^Issues/);
});
