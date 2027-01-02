// Somebody else's change disturbs nobody (RT-01.8), against the real binary with two people: what one
// types, drags, has selected and looks at stays, and what is open and gets deleted closes with a notice.
import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";

import {
  boxOf,
  card,
  clickHeader,
  header,
  note,
  selectGroup,
  tableCount,
  uncoverLowerRightTables,
} from "../e2e/canvas-behavior-pages";
import { admin } from "./account-steps";
import { shareShopWithMember } from "./access-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const tablesList = (page: Page) => page.getByRole("tabpanel", { name: "Tables" });
const inspector = (page: Page) => page.getByRole("tabpanel", { name: "Inspector" });
const columnName = (page: Page, columnId: string) =>
  page.locator(`[data-column-name="${columnId}"]`);
const deletedNotice = (page: Page, kind: string) =>
  page.getByText(`${admin.name} deleted this ${kind}.`, { exact: true });

type People = { page: Page; request: APIRequestContext; browser: Browser; origin: string };

/** The member's page and the admin's, both with the online shop open. */
async function openForBoth({ page, request, browser, origin }: People): Promise<Page> {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  await uncoverLowerRightTables(page);
  const adminPage = await openShopForAdmin(browser, origin);
  await uncoverLowerRightTables(adminPage);
  return adminPage;
}

/** Opens a table in the Tables list by its header on the canvas. */
async function openInList(page: Page, tableId: string, columnId: string): Promise<Locator> {
  await clickHeader(page, tableId);
  await page.getByRole("tab", { name: "Tables" }).click();
  const field = columnName(page, columnId);
  await expect(field).toBeVisible();
  return field;
}

async function renameColumn(page: Page, tableId: string, columnId: string, name: string) {
  const field = await openInList(page, tableId, columnId);
  await field.fill(name);
  await field.press("Tab");
}

async function deleteTable(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.keyboard.press("Delete");
  await expect(card(page, tableId)).toHaveCount(0);
}

/** Where it comes to rest: a dropped table can snap to the grid a frame after the pointer is released. */
async function restingBoxOf(locator: Locator) {
  let box = { x: Number.NaN, y: Number.NaN };
  await expect
    .poll(
      async () => {
        const earlierBox = box;
        box = await boxOf(locator);
        return box.x === earlierBox.x && box.y === earlierBox.y;
      },
      { intervals: [100] },
    )
    .toBe(true);
  return box;
}

async function storedColumnName(page: Page, columnId: string): Promise<string | undefined> {
  const { document } = await storedDocument(page);
  const columns = document.schema.tables.flatMap((table) => table.columns);
  return columns.find((column) => column.id === columnId)?.name;
}

/** Where the cursor is in a field. */
const cursorOf = (field: Locator) =>
  field.evaluate((input: HTMLInputElement) => [input.selectionStart, input.selectionEnd]);

test("RT-01.8 text being typed into a name field stays, with the cursor, and is sent on leaving", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  const field = await openInList(page, "users", "users.email");
  await field.fill("contact_address");
  await field.press("Home");
  await field.press("ArrowRight");

  // Another field of the table, and then the same one.
  await renameColumn(adminPage, "users", "users.phone", "mobile");
  await expect(columnName(page, "users.phone")).toHaveValue("mobile");
  await renameColumn(adminPage, "users", "users.email", "inbox");
  await expect(card(page, "users").locator('[data-column-row="users.email"]')).toContainText(
    "inbox",
  );
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("contact_address");
  expect(await cursorOf(field)).toEqual([1, 1]);

  await field.press("Tab");
  await expect.poll(() => storedColumnName(page, "users.email")).toBe("contact_address");
  await expect(columnName(adminPage, "users.email")).toHaveValue("contact_address");
  await adminPage.context().close();
});

test("RT-01.8 a field that only has the focus follows, and leaving it puts nothing back", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  const field = await openInList(page, "users", "users.email");
  await field.focus();
  await renameColumn(adminPage, "users", "users.email", "inbox");
  await expect(field).toHaveValue("inbox");
  await expect(field).toBeFocused();
  await field.press("Tab");
  // A change after it, so that one the field had sent would be there too.
  await renameColumn(page, "users", "users.phone", "mobile");
  await expect.poll(() => storedColumnName(page, "users.phone")).toBe("mobile");
  expect(await storedColumnName(page, "users.email")).toBe("inbox");
  await adminPage.context().close();
});

test("RT-01.8 a table being dragged goes on and ends where the person lets go", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  const start = await boxOf(header(page, "archived_orders"));
  const pointer = { x: start.x + 40, y: start.y + 12 };
  await page.mouse.move(pointer.x, pointer.y);
  await page.mouse.down();
  await page.mouse.move(pointer.x + 20, pointer.y - 60, { steps: 5 });
  const held = await boxOf(card(page, "archived_orders"));

  // The same table is moved and renamed, and another one is changed.
  await clickHeader(adminPage, "archived_orders");
  await adminPage.keyboard.press("Shift+ArrowDown");
  await renameColumn(adminPage, "users", "users.email", "inbox");
  await expect(card(page, "users").locator('[data-column-row="users.email"]')).toContainText(
    "inbox",
  );
  expect(await boxOf(card(page, "archived_orders"))).toEqual(held);

  await page.mouse.move(pointer.x + 48, pointer.y - 120, { steps: 5 });
  await page.mouse.up();
  const released = await restingBoxOf(card(page, "archived_orders"));
  expect(released.y).toBeLessThan(held.y - 30);
  await expect
    .poll(async () => {
      const mine = (await storedDocument(page)).document.layout.tables.archived_orders;
      return mine && mine.y < 400 && mine.x > 1330;
    })
    .toBe(true);
  const saved = await boxOf(card(page, "archived_orders"));
  expect(Math.abs(saved.x - released.x)).toBeLessThan(1);
  expect(Math.abs(saved.y - released.y)).toBeLessThan(1);
  await adminPage.context().close();
});

test("RT-01.8 a dragged table that is deleted ends the drag with the notice", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  const start = await boxOf(header(page, "archived_orders"));
  const pointer = { x: start.x + 40, y: start.y + 12 };
  await page.mouse.move(pointer.x, pointer.y);
  await page.mouse.down();
  await page.mouse.move(pointer.x + 20, pointer.y - 60, { steps: 5 });

  await deleteTable(adminPage, "archived_orders");
  await expect(deletedNotice(page, "table")).toBeVisible();
  await expect(card(page, "archived_orders")).toHaveCount(0);
  await page.mouse.move(pointer.x + 40, pointer.y - 90, { steps: 5 });
  await page.mouse.up();
  await expect(card(page, "archived_orders")).toHaveCount(0);

  // The next drag works as ever.
  const other = await boxOf(header(page, "users"));
  await page.mouse.move(other.x + 40, other.y + 12);
  await page.mouse.down();
  await page.mouse.move(other.x + 40, other.y - 60, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(async () => (await storedDocument(page)).document.layout.tables.users?.y)
    .toBeLessThan(70);
  await adminPage.context().close();
});

test("SE-01.1 Shift-click selects several tables of a live diagram", async ({ page, request }) => {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const isSelected = (tableId: string) =>
    expect(page.locator(`.svelte-flow__node[data-id="${tableId}"]`)).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  await clickHeader(page, "users");
  await isSelected("users");
  await clickHeader(page, "orders", ["Shift"]);
  await isSelected("orders");
  await isSelected("users");
  await expect(page.getByRole("region", { name: "Selected tables" })).toContainText("orders");
});

test("RT-01.8 the selection, pan and zoom stay, and what is deleted leaves the selection", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(page, "users");
  await clickHeader(page, "orders", ["Shift"]);
  await clickHeader(page, "products", ["Shift"]);
  await page.getByRole("tab", { name: "Inspector" }).click();
  const selected = page.getByRole("region", { name: "Selected tables" });
  await expect(selected).toContainText("products");
  const view = page.locator(".svelte-flow__viewport").first();
  const viewBefore = await view.getAttribute("style");

  await renameColumn(adminPage, "users", "users.email", "inbox");
  await expect(card(page, "users").locator('[data-column-row="users.email"]')).toContainText(
    "inbox",
  );
  await expect(selected).toContainText("users");
  await deleteTable(adminPage, "products");
  await expect(deletedNotice(page, "table")).toBeVisible();
  await expect(selected).not.toContainText("products");
  await expect(selected).toContainText("users");
  await expect(selected).toContainText("orders");
  expect(await view.getAttribute("style")).toBe(viewBefore);
  await adminPage.context().close();
});

test("RT-01.8 a table open in the list closes with the notice, which has what was being typed", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  const field = await openInList(page, "users", "users.email");
  await field.fill("contact_address");
  await deleteTable(adminPage, "users");
  await expect(deletedNotice(page, "table")).toBeVisible();
  await expect(page.getByText("You were typing: contact_address")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy text" })).toBeVisible();
  await expect(tablesList(page).getByRole("list", { name: "Columns of users" })).toHaveCount(0);
  // The field sent nothing on its way out.
  await expect(page.getByText("contact_address")).toHaveCount(1);
  await adminPage.context().close();
});

test("RT-01.8 the Inspector of a deleted table and of a deleted group closes with the notice", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(page, "users");
  await page.getByRole("tab", { name: "Inspector" }).click();
  await expect(inspector(page).getByLabel("Name", { exact: true })).toHaveValue("users");
  await deleteTable(adminPage, "users");
  await expect(deletedNotice(page, "table")).toBeVisible();
  await expect(inspector(page).getByLabel("Name", { exact: true })).toHaveCount(0);

  await selectGroup(page, "sales");
  await expect(inspector(page).getByLabel("Group name")).toHaveValue("Sales");
  await selectGroup(adminPage, "sales");
  await adminPage.getByRole("tab", { name: "Inspector" }).click();
  await inspector(adminPage).getByRole("button", { name: "Delete group" }).click();
  await expect(deletedNotice(page, "group")).toBeVisible();
  await expect(inspector(page).getByLabel("Group name")).toHaveCount(0);
  await adminPage.context().close();
});

test("RT-01.8 a note being written closes with the notice and the text", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  await note(page, "note-ungrouped").dblclick();
  const text = note(page, "note-ungrouped").getByRole("textbox");
  await text.fill("Ask Bea about these");
  await note(adminPage, "note-ungrouped").click();
  await adminPage.keyboard.press("Delete");
  await expect(note(adminPage, "note-ungrouped")).toHaveCount(0);
  await expect(deletedNotice(page, "note")).toBeVisible();
  await expect(page.getByText("You were typing: Ask Bea about these")).toBeVisible();
  await expect(note(page, "note-ungrouped")).toHaveCount(0);
  await adminPage.context().close();
});

test("RT-01.8 one's own deletion and what nobody has open give no notice", async ({
  page,
  request,
  browser,
  server,
}) => {
  const adminPage = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(page, "users");
  await deleteTable(adminPage, "archived_orders");
  await expect(tableCount(page)).toContainText(/(^|\D)16 tables/);
  await deleteTable(page, "users");
  await expect(tableCount(adminPage)).toContainText(/(^|\D)15 tables/);
  await expect(page.getByText(/ deleted this /)).toHaveCount(0);
  await expect(adminPage.getByText(/ deleted this /)).toHaveCount(0);
  await adminPage.context().close();
});
