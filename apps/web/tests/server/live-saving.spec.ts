// A diagram on a server is saved as it is changed (RT-07.1, RT-07.2, RT-07.5), against the real
// binary: over the live connection, for everybody who has it open.
import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { tableCount } from "../e2e/canvas-behavior-pages";
import { openSavedShopEditor } from "../e2e/saving-editor-pages";
import {
  confirmTag,
  openHistoryTab,
  tagButton,
  tagDialog,
  tagDialogName,
  versionNames,
} from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import {
  onlineShopId,
  onlineShopText,
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storedDocument,
  storeOnlineShop,
} from "./diagram-steps";
import { followLiveConnection, openShopForAdmin, recordWholeSaves } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const status = (page: Page) => page.getByTestId("saved-state");
const versionsAddress = `/api/diagrams/${onlineShopId}/versions`;

/** Adds a table on the canvas and leaves its name as it is. */
async function addTable(page: Page): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await page.keyboard.press("Escape");
}

async function openSettings(page: Page) {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await page.getByRole("menuitem", { name: "Diagram settings" }).click();
  return page.getByRole("dialog", { name: "Diagram settings" });
}

test("a table added by one person is on the other's canvas without a reload", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await expect(tableCount(adminPage)).toContainText(/(^|\D)17 tables/);

  await addTable(page);
  await expect(tableCount(adminPage)).toContainText(/(^|\D)18 tables/);
  await expect(status(adminPage)).toHaveText(/^saved /);

  // And the other way round, on top of it.
  await addTable(adminPage);
  await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.length)
    .toBe(19);
  await adminPage.context().close();
});

test("RT-07.1 a change is stored as it is made, and the status says Saving... until it is confirmed", async ({
  page,
}) => {
  const connection = await followLiveConnection(page);
  await openOnlineShopFromServer(page);
  const wholeSaves = recordWholeSaves(page);

  // The first change is only for knowing that it is live.
  await renameDiagram(page, "Book shop");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Book shop" });
  await expect(status(page)).toHaveText(/^saved now/);
  expect(connection.sentBatches).toHaveLength(1);

  connection.holdAnswers();
  await renameDiagram(page, "Corner shop");
  await expect(status(page)).toHaveText(/^saving\.\.\./);
  // On the server before the page is told so.
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 3, name: "Corner shop" });
  // Save has nothing else to send.
  await page.keyboard.press("ControlOrMeta+s");
  await status(page).click();
  await expect(status(page)).toHaveText(/^saving\.\.\./);
  expect(connection.sentBatches).toHaveLength(2);

  connection.releaseAnswers();
  await expect(status(page)).toHaveText(/^saved now/);
  await page.keyboard.press("ControlOrMeta+s");
  await expect(status(page)).toHaveText(/^saved now/);
  expect(connection.sentBatches).toHaveLength(2);
  expect(wholeSaves).toEqual([]);
  expect(await storedDiagram(page)).toEqual({ revision: 3, name: "Corner shop" });
});

test("RT-07.1 leaving waits until the server has the change, and asks nothing", async ({
  page,
  server,
}) => {
  const connection = await followLiveConnection(page);
  await openOnlineShopFromServer(page);
  const wholeSaves = recordWholeSaves(page);
  await renameDiagram(page, "Book shop");
  await expect(status(page)).toHaveText(/^saved now/);

  connection.holdAnswers();
  await renameDiagram(page, "Corner shop");
  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 3, name: "Corner shop" });
  await expect(page).toHaveURL(`${server.origin}/d/${onlineShopId}`);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  connection.releaseAnswers();
  await expect(page).toHaveURL(`${server.origin}/`);
  expect(wholeSaves).toEqual([]);
});

test("RT-07.1 a reload after a change offers nothing to restore", async ({ page }) => {
  await openOnlineShopFromServer(page);
  await renameDiagram(page, "Corner shop");
  await expect(status(page)).toHaveText(/^saved now/);
  await page.reload();
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  await expect(status(page)).toHaveText(/^saved /);
  await expect(page.getByRole("button", { name: "Discard" })).toHaveCount(0);
});

test("RT-07.2 autosave is disabled with its sentence, and a diagram that had it off keeps that", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  const created = await page.request.post("/api/diagrams", {
    data: onlineShopText.replace('"autosave_seconds": 20', '"autosave_seconds": null'),
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await openOnlineShop(page);

  const dialog = await openSettings(page);
  const autosave = dialog.getByRole("checkbox", { name: "Autosave" });
  await expect(autosave).toBeDisabled();
  await expect(autosave).not.toBeChecked();
  await expect(autosave).toHaveAccessibleDescription("Changes are saved as you make them.");
  await dialog.getByRole("textbox", { name: "Name" }).fill("Corner shop");
  await dialog.getByRole("button", { name: "Apply" }).click();

  // No Save, and still it is on the server.
  await expect
    .poll(async () => {
      const { document } = await storedDocument(page);
      return { name: document.name, autosaveSeconds: document.settings.autosave_seconds };
    })
    .toEqual({ name: "Corner shop", autosaveSeconds: null });
  await expect(status(page)).toHaveText(/^saved now/);
});

test("RT-07.2 with autosave on, its interval is disabled too", async ({ page }) => {
  await storeOnlineShop(page);
  await openOnlineShop(page);
  const dialog = await openSettings(page);
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toBeChecked();
  await expect(dialog.getByRole("checkbox", { name: "Autosave" })).toBeDisabled();
  const chosen = dialog.getByRole("radio", { name: "20 seconds" });
  await expect(chosen).toBeChecked();
  await expect(chosen).toBeDisabled();
});

test("RT-07.2 /draw keeps the autosave switch and opens no connection", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const connections: string[] = [];
  page.on("websocket", (socket) => connections.push(socket.url()));
  await openSavedShopEditor(page, "real", playgroundDiagrams);
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "File" })
    .click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Autosave" })).toBeEnabled();
  expect(connections).toEqual([]);
});

test("RT-07.5 tagging waits for one's own change and takes what the other person changed along", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await openHistoryTab(page);
  // Both are live once a change of each has reached the other.
  await addTable(page);
  await expect(tableCount(adminPage)).toContainText(/(^|\D)18 tables/);
  await addTable(adminPage);
  await expect(tableCount(page)).toContainText(/(^|\D)19 tables/);

  const tagRequests: unknown[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "POST" && new URL(sent.url()).pathname === versionsAddress) {
      tagRequests.push(sent.postDataJSON());
    }
  });
  connection.holdAnswers();
  await renameDiagram(page, "Corner shop");
  // The page does not have this one when it tags.
  await addTable(adminPage);
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.length)
    .toBe(20);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe("Corner shop");

  await tagButton(page).click();
  await tagDialogName(page).fill("Release 1");
  await confirmTag(page).click();
  await expect(tagDialog(page)).toBeVisible();
  expect(tagRequests).toEqual([]);

  connection.releaseAnswers();
  await expect(tagDialog(page)).toHaveCount(0);
  await expect(versionNames(page)).toHaveText(["Release 1"]);
  expect(tagRequests).toEqual([{ name: "Release 1", note: "" }]);
  await expect(page.locator("[data-revision-conflict-dialog]")).toHaveCount(0);

  const { revision } = await storedDiagram(page);
  const versions = (await (await page.request.get(versionsAddress)).json()) as {
    version_id: string;
    revision: number;
  }[];
  expect(versions.map((version) => version.revision)).toEqual([revision]);
  const tagged = await page.request.get(`${versionsAddress}/${versions[0]?.version_id}`);
  const { document } = (await tagged.json()) as {
    document: { name: string; schema: { tables: unknown[] } };
  };
  expect(document.name).toBe("Corner shop");
  expect(document.schema.tables).toHaveLength(20);
  await adminPage.context().close();
});
