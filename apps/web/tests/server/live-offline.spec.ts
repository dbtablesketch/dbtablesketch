// A lost network costs nobody a change (RT-04.5, RT-04.6), against the real binary. The page's
// connection goes through the test, which ends it and lets it through again.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { card, clickHeader, uncoverLowerRightTables } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storedDocument,
} from "./diagram-steps";
import {
  followLiveConnection,
  keptChangeCount,
  openShopForAdmin,
  type FollowedConnection,
} from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const status = (page: Page) => page.getByTestId("saved-state");
const title = (page: Page) => page.getByTestId("editor-title");
const refusedList = (page: Page) =>
  page.getByRole("dialog", { name: "Some of your changes met somebody else's" });
const awayQuestion = (page: Page) =>
  page.getByRole("dialog", { name: "This diagram changed while you were away." });
const recoveryOffer = (page: Page) => page.getByTestId("recovery-offer");

async function renameColumn(page: Page, tableId: string, columnId: string, name: string) {
  await clickHeader(page, tableId);
  await page.getByRole("tab", { name: "Tables" }).click();
  const field = page.locator(`[data-column-name="${columnId}"]`);
  await field.fill(name);
  await field.press("Tab");
}

async function storedColumnName(page: Page, columnId: string): Promise<string | undefined> {
  const { document } = await storedDocument(page);
  const columns = document.schema.tables.flatMap((table) => table.columns);
  return columns.find((column) => column.id === columnId)?.name;
}

/** The shop open and live in the test's page, whose person owns it. */
async function openLiveShop(page: Page): Promise<FollowedConnection> {
  const connection = await followLiveConnection(page);
  await openOnlineShopFromServer(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  return connection;
}

/** The page's person without a network, beside the admin, who has one. */
async function openWithOneOffline(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<{ adminPage: Page; connection: FollowedConnection }> {
  await shareShopWithMember(page, request, "edit");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await uncoverLowerRightTables(page);
  const adminPage = await openShopForAdmin(browser, origin);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  connection.loseNetwork();
  return { adminPage, connection };
}

test("RT-04.5 without a network editing and undo go on, and closing the tab asks", async ({
  page,
}) => {
  const connection = await openLiveShop(page);
  connection.loseNetwork();
  await renameDiagram(page, "Corner shop");
  await expect(status(page)).toHaveText("Offline. 1 change is waiting.");
  await renameDiagram(page, "Village shop");
  await expect(status(page)).toHaveText("Offline. 2 changes are waiting.");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(title(page)).toHaveText("Corner shop");
  await expect(status(page)).toHaveText("Offline. 3 changes are waiting.");

  const question = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await question;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  expect((await storedDiagram(page)).name).toBe("Online shop");

  await connection.comeOnline();
  await expect(status(page)).toHaveText(/^saved /);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");
  // Each of them once.
  expect((await storedDiagram(page)).revision).toBe(4);
  await expect(refusedList(page)).toHaveCount(0);
});

test("RT-04.5 back online both have the changes of both, and what was refused is in one list", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage, connection } = await openWithOneOffline(page, request, browser, server.origin);
  await renameColumn(page, "users", "users.email", "contact");
  await renameColumn(page, "users", "users.phone", "mobile");
  await renameColumn(page, "orders", "orders.status", "state");
  await expect(status(page)).toHaveText("Offline. 3 changes are waiting.");

  await clickHeader(adminPage, "users");
  await adminPage.keyboard.press("Delete");
  await expect(card(adminPage, "users")).toHaveCount(0);
  await renameDiagram(adminPage, "Corner shop");
  await expect(status(adminPage)).toHaveText(/^saved /);
  await expect(card(page, "users")).toBeVisible();

  await connection.comeOnline();
  const list = refusedList(page);
  await expect(list.getByRole("listitem")).toHaveCount(2);
  for (const [position, name] of ["contact", "mobile"].entries()) {
    const refused = list.getByRole("listitem").nth(position);
    await expect(refused).toContainText(`was not applied: ${admin.name} deleted the table users.`);
    await expect(refused).toContainText(`You wrote: ${name}`);
  }
  await list.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(list).toHaveCount(0);

  await expect(title(page)).toHaveText("Corner shop");
  await expect(card(page, "users")).toHaveCount(0);
  await expect(
    card(adminPage, "orders").locator('[data-column-row="orders.status"]'),
  ).toContainText("state");
  await expect(status(page)).toHaveText(/^saved /);
  expect(await storedColumnName(page, "orders.status")).toBe("state");
  await adminPage.context().close();
});

test("RT-04.6 after more than a day nothing is sent, and Reload opens the diagram of now", async ({
  page,
}) => {
  const connection = await openLiveShop(page);
  connection.loseNetwork();
  await renameDiagram(page, "Village shop");
  await expect(status(page)).toHaveText("Offline. 1 change is waiting.");
  // What the server says once the changes of that day are gone, which a Rust test has it say.
  connection.changeNextJoin({ answer: { type: "reload_needed" } });
  await connection.comeOnline();

  const question = awayQuestion(page);
  await expect(question).toContainText("none of them was sent");
  await expect(title(page)).toHaveText("Village shop");
  expect(connection.sentBatches).toEqual([]);
  // Closed, it still waits for its answer.
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await status(page).click();
  await question.getByRole("button", { name: "Reload" }).click();
  await expect(question).toHaveCount(0);
  await expect(title(page)).toHaveText("Online shop");
  await expect(status(page)).toHaveText(/^saved /);
  await expect(recoveryOffer(page)).toHaveCount(0);

  await renameDiagram(page, "Corner shop");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("RT-04.6 Save as a copy keeps the changes of the day away in a diagram of their own", async ({
  page,
}) => {
  const connection = await openLiveShop(page);
  connection.loseNetwork();
  await renameColumn(page, "users", "users.email", "contact");
  await expect(status(page)).toHaveText("Offline. 1 change is waiting.");
  connection.changeNextJoin({ answer: { type: "reload_needed" } });
  await connection.comeOnline();
  await awayQuestion(page).getByRole("button", { name: "Save as a copy" }).click();
  await expect(title(page)).toHaveText("Copy of Online shop");
  expect(new URL(page.url()).pathname).not.toContain(onlineShopId);
  await expect(card(page, "users")).toHaveCount(0);
  await expect(page.getByText("contact", { exact: true }).first()).toBeVisible();
  expect(await storedColumnName(page, "users.email")).toBe("email");
});

test("RT-04.6 without waiting changes it is loaded again by itself, where the person looks", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage, connection } = await openWithOneOffline(page, request, browser, server.origin);
  const canvas = page.locator(".svelte-flow__pane").first();
  await canvas.hover({ position: { x: 700, y: 500 } });
  await page.mouse.wheel(120, 90);
  const view = page.locator(".svelte-flow__viewport").first();
  const readView = () => view.getAttribute("style");
  // The wheel's pan is over once two looks at it are the same.
  let viewBefore = await readView();
  await expect
    .poll(async () => {
      const before = viewBefore;
      viewBefore = await readView();
      return viewBefore === before;
    })
    .toBe(true);
  await renameDiagram(adminPage, "Corner shop");
  await expect(status(adminPage)).toHaveText(/^saved /);

  const loaded = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      new URL(response.url()).pathname === `/api/diagrams/${onlineShopId}`,
  );
  connection.changeNextJoin({ answer: { type: "reload_needed" } });
  await connection.comeOnline();
  await loaded;
  await expect(title(page)).toHaveText("Corner shop");
  await expect(awayQuestion(page)).toHaveCount(0);
  await expect(card(page, "orders")).toBeVisible();
  expect(await readView()).toBe(viewBefore);
  await adminPage.context().close();
});

test("PG-08.3 a tab closed without a network leaves its changes, which are offered and sent", async ({
  page,
  context,
}) => {
  const connection = await openLiveShop(page);
  // The first is on the server and its answer is lost with the network.
  connection.holdAnswers();
  await renameDiagram(page, "Corner shop");
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");
  connection.loseNetwork();
  await renameColumn(page, "users", "users.email", "contact");
  await expect(status(page)).toHaveText("Offline. 2 changes are waiting.");
  await expect.poll(() => keptChangeCount(page)).toBe(2);
  await page.close();

  const nextPage = await context.newPage();
  const nextConnection = await followLiveConnection(nextPage);
  await openOnlineShop(nextPage, "Corner shop");
  await expect(recoveryOffer(nextPage)).toBeVisible();
  expect(nextConnection.sentBatches).toEqual([]);
  await recoveryOffer(nextPage).getByRole("button", { name: "Restore changes" }).click();
  await expect(recoveryOffer(nextPage)).toHaveCount(0);
  await expect.poll(() => storedColumnName(nextPage, "users.email")).toBe("contact");
  await expect(status(nextPage)).toHaveText(/^saved /);
  // Only the one the server did not have was sent.
  expect(nextConnection.sentBatches).toHaveLength(1);
  expect((await storedDiagram(nextPage)).revision).toBe(3);
  await expect.poll(() => keptChangeCount(nextPage)).toBe(0);

  await nextPage.reload();
  await expect(status(nextPage)).toHaveText(/^saved /);
  await expect(recoveryOffer(nextPage)).toHaveCount(0);
});

test("PG-08.3 a tab closed after the server had everything offers nothing", async ({
  page,
  context,
}) => {
  const connection = await openLiveShop(page);
  connection.holdAnswers();
  await renameDiagram(page, "Corner shop");
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");
  await expect.poll(() => keptChangeCount(page)).toBe(1);
  await page.close();

  const nextPage = await context.newPage();
  await openOnlineShop(nextPage, "Corner shop");
  await expect(title(nextPage)).toHaveText("Corner shop");
  await expect.poll(() => keptChangeCount(nextPage)).toBe(0);
  await expect(recoveryOffer(nextPage)).toHaveCount(0);
});
