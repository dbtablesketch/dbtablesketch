// Attaching a discussion to something else, and Detach (DS-05.3), against the real binary and in the
// design preview: with the mouse, in the Tables list, by keyboard and with comment alone.
import type { Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import {
  boxOf,
  card,
  clickHeader,
  columnRowOnCanvas,
  emptyCanvasPoint,
  exposedLinePoint,
  groupHeaderPoint,
  note,
} from "../e2e/canvas-behavior-pages";
import {
  canvasViewport,
  generateDiagram,
  waitForCanvas,
  withOptimizedView,
} from "../e2e/canvas-diagrams";
import { canvasRegion, codeRegion, selectedTableNode, showView } from "../e2e/code-mode-pages";
import { tablesList } from "../e2e/columns-checks-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import { openDesignPreview } from "./design-preview-steps";
import { storeOnlineShop } from "./diagram-steps";
import {
  openWholeShop,
  orders,
  replaceShop,
  reviewNote,
  sales,
  shopWithoutThem,
  users,
} from "./discussed-shop";
import { badgeOf, zoomTo } from "./discussion-badge-steps";
import {
  chooseForDiscussion,
  discussedObject,
  discussionRow,
  discussionsTab,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { followLiveConnection, refuseLiveConnections } from "./live-steps";
import { selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Who is in here?";
const line = (page: Page) => page.locator("[data-choosing-line]");

/** The mode with its line, once that is on the page. */
async function startChoosing(page: Page): Promise<void> {
  await chooseForDiscussion(page, "Attach to another object");
  await expect(line(page)).toContainText("Choose the table, group or note for this discussion.");
  await expect(line(page).getByRole("button", { name: "Cancel" })).toBeFocused();
}

/** The whole shop with the open discussion about the table users. */
async function openShopWithQuestion(page: Page): Promise<void> {
  await openWholeShop(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
}

test("DS-05.3 a click on a table attaches the discussion, and a column, a line and the empty canvas do nothing", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  await openShopWithQuestion(page);
  await selectTable(page, "products");
  await expect(selectedTableNode(page)).toHaveAttribute("data-id", "products");
  await expect(badgeOf(page, "users")).toBeVisible();

  await startChoosing(page);
  await columnRowOnCanvas(page, "orders", "orders.status").click();
  const linePlace = await exposedLinePoint(page, "orders.user_id->users.id");
  await page.mouse.click(linePlace.x, linePlace.y);
  const emptyPlace = await emptyCanvasPoint(page);
  await page.mouse.click(emptyPlace.x, emptyPlace.y);
  await page.mouse.dblclick(emptyPlace.x, emptyPlace.y);
  await page.mouse.click(emptyPlace.x, emptyPlace.y, { button: "right" });
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(line(page)).toBeVisible();
  await expect(discussedObject(page)).toHaveText(/users/);

  // Both clicks of a double-click are the choice: the table is not opened.
  await card(page, "orders")
    .locator(".table-header")
    .dblclick({ position: { x: 40, y: 2 } });
  await expect(line(page)).toHaveCount(0);
  await expect(discussedObject(page)).toHaveText(/orders/);
  await expect(page.getByText("The discussion is attached to the table orders")).toBeVisible();
  await expect(badgeOf(page, "users")).toHaveCount(0);
  await expect(badgeOf(page, "orders")).toHaveAccessibleName("orders, 1 open discussion");
  // No selection changed, and there is nothing to undo.
  await expect(selectedTableNode(page)).toHaveAttribute("data-id", "products");
  await expect(selectedTableNode(page)).toHaveCount(1);
  await expect(page.getByTestId("status-bar")).toContainText("17 tables");
});

test("DS-05.3 Esc and Cancel end the mode and give the focus back, and Esc does nothing else", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  await openShopWithQuestion(page);
  await selectTable(page, "products");

  await startChoosing(page);
  await page.keyboard.press("Escape");
  await expect(line(page)).toHaveCount(0);
  await expect(selectedTableNode(page)).toHaveAttribute("data-id", "products");
  await expect(panelButton(page, "Discussion actions")).toBeFocused();

  await startChoosing(page);
  await page.keyboard.press("Enter");
  await expect(line(page)).toHaveCount(0);
  await expect(panelButton(page, "Discussion actions")).toBeFocused();
  await expect(discussedObject(page)).toHaveText(/users/);

  // Afterwards a click selects again.
  await selectTable(page, "orders");
  await expect(selectedTableNode(page)).toHaveAttribute("data-id", "orders");
});

test("DS-05.3 a table and a group are chosen in the Tables list, and Detach is for the whole diagram", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  await openShopWithQuestion(page);

  await startChoosing(page);
  await tablesList(page).locator('[data-list-group="sales"]').click();
  await expect(discussedObject(page)).toHaveText(/Sales/);
  await expect(badgeOf(page, "sales")).toBeVisible();
  // The folder stayed as it was.
  await expect(tablesList(page).locator('[data-list-group="sales"]')).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  await startChoosing(page);
  await tablesList(page).locator('[data-list-table="orders"]').click();
  await expect(discussedObject(page)).toHaveText(/orders/);
  await expect(selectedTableNode(page)).toHaveCount(0);

  await chooseForDiscussion(page, "Detach");
  await expect(discussedObject(page)).toHaveText("Whole diagram");
  await expect(badgeOf(page, "orders")).toHaveCount(0);
  await panelButton(page, "Discussion actions").click();
  await expect(page.getByRole("menuitem", { name: "Detach" })).toHaveCount(0);
});

test("DS-05.3 DS-03.1 the discussion of a deleted table is attached to a group by keyboard and resolved", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "edit");
  // The first look, before anything is there: what comes later is unread.
  await openWholeShop(page);
  await openDiscussionsTab(page);
  await startDiscussionThroughApi(request, question, users);
  await setPageVisibility(page, "visible");
  await expect(discussionsTab(page)).toHaveAccessibleName(/1\s*unread$/);
  await selectTable(page, "users");
  await page.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);
  await expect(discussionRow(page, question)).toContainText("Deleted table users");

  await discussionRow(page, question).getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(discussedObject(page)).toHaveText("Deleted table users");
  await panelButton(page, "Discussion actions").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Attach to another object" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(line(page).getByRole("button", { name: "Cancel" })).toBeFocused();
  const salesHeader = page.locator('[data-group-header="sales"]');
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(salesHeader).toBeFocused({ timeout: 200 });
  }).toPass();
  await page.keyboard.press("Enter");
  await expect(discussedObject(page)).toHaveText(/Sales/);
  await expect(panelButton(page, "Discussion actions")).toBeFocused();
  await expect(badgeOf(page, "sales")).toHaveAccessibleName("Sales, 1 open discussion");

  await panelButton(page, "Resolve").focus();
  await page.keyboard.press("Enter");
  await expect(panelButton(page, "Undo")).toBeVisible();
  await expect(badgeOf(page, "sales")).toHaveCount(0);
});

test("DS-05.3 with comment alone a note is chosen on the canvas, and a lowered level ends the mode", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "comment");
  await startDiscussionThroughApi(request, question, users);
  await openShopWithQuestion(page);
  await startChoosing(page);
  await note(page, reviewNote.id).click();
  await expect(discussedObject(page)).toHaveText(/reviews: one review/);
  await expect(badgeOf(page, reviewNote.id)).toBeVisible();

  await startChoosing(page);
  await grantLevel(request, memberId, "view");
  await expect(line(page)).toHaveCount(0);
  await expect(page.getByText("You can no longer write here.")).toBeVisible();
  await expect(discussedObject(page)).toHaveText(/reviews: one review/);
});

test("DS-05.3 a lost connection ends the mode", async ({ page }) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  const connection = await followLiveConnection(page);
  await openShopWithQuestion(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await startChoosing(page);
  connection.loseNetwork();
  await expect(line(page)).toHaveCount(0);
  await expect(page.getByText("The connection was lost.")).toBeVisible();
  await expect(discussedObject(page)).toHaveText(/users/);
});

test("DS-05.3 an object that the saved diagram lacks is not chosen, and it says so", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  await refuseLiveConnections(page);
  await openShopWithQuestion(page);
  await startChoosing(page);
  await replaceShop(page, shopWithoutThem());
  await note(page, reviewNote.id).click();
  await expect(page.getByText(/^The saved diagram does not have the note reviews/)).toBeVisible();
  await expect(line(page)).toHaveCount(0);
  await expect(discussedObject(page)).toHaveText(/users/);
});

test("DS-05.3 from the view Code the canvas comes first", async ({ page }) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, question, users);
  await openShopWithQuestion(page);
  await showView(page, "Code");
  await expect(canvasRegion(page)).toHaveCount(0);
  await startChoosing(page);
  await expect(canvasRegion(page)).toBeVisible();
  await expect(codeRegion(page)).toBeVisible();
  await tablesList(page).locator('[data-list-table="orders"]').click();
  await expect(discussedObject(page)).toHaveText(/orders/);
});

test("DS-05.3 a pan that begins on a table drawn as a rectangle chooses nothing, and a click there does", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await setUpThroughApi(page.request);
  const diagram = generateDiagram(2000);
  const created = await page.request.post("/api/diagrams", {
    data: diagram.text,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await startDiscussionThroughApi(page.request, question, { kind: "diagram" }, diagram.id);
  await withOptimizedView(page);
  await page.addInitScript(({ key, view }) => localStorage.setItem(key, JSON.stringify(view)), {
    key: `dbtablesketch.viewport.${diagram.id}`,
    view: { x: 100, y: 200, zoom: 0.1 },
  });
  await page.goto(`/d/${diagram.id}`);
  await waitForCanvas(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
  const rectangles = page.getByTestId("table-rectangles");
  await expect(rectangles).toBeVisible();
  /** On table_0001, which is at 0, 0 of the diagram and 24 by 3.4 pixels here. */
  const firstTablePlace = async () => {
    const box = await boxOf(rectangles);
    const view = await canvasViewport(page);
    return { x: box.x + view.x + 12, y: box.y + view.y + 2 };
  };

  await startChoosing(page);
  const start = await firstTablePlace();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 60, start.y + 40, { steps: 6 });
  await page.mouse.up();
  // The table went along with the pointer, which is still on it.
  await expect.poll(async () => (await firstTablePlace()).x).toBeGreaterThan(start.x + 40);
  await expect(rectangles).toBeVisible();
  await expect(line(page)).toBeVisible();
  await expect(discussedObject(page)).toHaveText("Whole diagram");

  const end = await firstTablePlace();
  await page.mouse.click(end.x, end.y);
  await expect(line(page)).toHaveCount(0);
  await expect(discussedObject(page)).toHaveText(/table_0001/);
});

test("DS-05.3 the preview attaches a discussion as the editor does", async ({ page }) => {
  await setUpThroughApi(page.request);
  await openDesignPreview(page, "?show=discussions");
  await discussionsTab(page).click();
  await openDiscussion(page, "Do we need this table at all?");
  await expect(discussedObject(page)).toHaveText("Deleted table coupons");
  await clickHeader(page, "users");
  await expect(selectedTableNode(page)).toHaveAttribute("data-table-node", "users");

  await startChoosing(page);
  const emptyPlace = await emptyCanvasPoint(page);
  await page.mouse.click(emptyPlace.x, emptyPlace.y);
  await expect(line(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(line(page)).toHaveCount(0);
  await expect(discussedObject(page)).toHaveText("Deleted table coupons");
  await expect(selectedTableNode(page)).toHaveAttribute("data-table-node", "users");

  await startChoosing(page);
  const headerPlace = await groupHeaderPoint(page, "accounts");
  await page.mouse.click(headerPlace.x, headerPlace.y);
  await expect(discussedObject(page)).toHaveText(/Accounts/);
  await expect(selectedTableNode(page)).toHaveAttribute("data-table-node", "users");
  await chooseForDiscussion(page, "Detach");
  await expect(discussedObject(page)).toHaveText("Whole diagram");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-05.3 DS-03.1 pictures of the badges and of the line over the canvas in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await storeOnlineShop(page);
    await startDiscussionThroughApi(page.request, question, users);
    await startDiscussionThroughApi(page.request, "Why two totals?", orders);
    await startDiscussionThroughApi(page.request, "One group?", sales);
    await startDiscussionThroughApi(page.request, "Still true?", reviewNote);
    await openShopWithQuestion(page);
    await expect(badgeOf(page, "users")).toBeVisible();
    // CI keeps this folder, for somebody to look at.
    const takePicture = (name: string) =>
      page.screenshot({ path: `test-results/pictures/badges-${colorScheme}-${name}.png` });
    for (const percent of [100, 50, 25]) {
      await zoomTo(page, percent);
      await takePicture(`${percent}`);
    }
    await page.keyboard.press("Shift+1");
    await startChoosing(page);
    await takePicture("choosing");
    const { violations } = await new AxeBuilder({ page }).include("[data-choosing-line]").analyze();
    expect(violations).toEqual([]);
  });
}
