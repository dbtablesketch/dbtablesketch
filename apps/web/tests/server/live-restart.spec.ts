// A server that restarts while somebody edits (RT-04.8), with the real binary and real connections.
import type { Page } from "@playwright/test";

import {
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storedDocument,
} from "./diagram-steps";
import { followLiveConnection, keptChangeCount } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const status = (page: Page) => page.getByTestId("saved-state");
const title = (page: Page) => page.getByTestId("editor-title");
const updateBanner = (page: Page) => page.getByRole("complementary", { name: "Update" });

async function addTable(page: Page): Promise<void> {
  await page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  await page.keyboard.press("Escape");
}

test("RT-04.8 a killed server loses nothing, and the editor comes back by itself", async ({
  page,
  server,
}) => {
  // The server starts twice, and the editor may wait some seconds between two tries.
  test.setTimeout(90_000);
  await openOnlineShopFromServer(page);
  await renameDiagram(page, "Corner shop");
  await expect(status(page)).toHaveText(/^saved now/);
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });

  await server.kill();
  await addTable(page);
  await expect(status(page)).toHaveText(/^Offline\. .* waiting\.$/);
  await server.startAgain();
  await expect(status(page)).toHaveText(/^saved /, { timeout: 40_000 });
  await expect(title(page)).toHaveText("Corner shop");
  const { document } = await storedDocument(page);
  expect(document.name).toBe("Corner shop");
  expect(document.schema.tables).toHaveLength(18);
  await expect(updateBanner(page)).toHaveCount(0);
});

test("RT-04.8 after an update the page says so, and the next one sends what waited", async ({
  page,
}) => {
  const connection = await followLiveConnection(page);
  await openOnlineShopFromServer(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  connection.loseNetwork();
  await renameDiagram(page, "Corner shop");
  await expect(status(page)).toHaveText("Offline. 1 change is waiting.");
  // The page is one of an older version, as the server sees it.
  connection.changeNextJoin({ appVersion: "0.0.1" });
  await connection.comeOnline();

  await expect(updateBanner(page)).toContainText("DBTableSketch was updated.");
  await expect(updateBanner(page)).toContainText("Your changes are kept in this browser");
  await expect(title(page)).toHaveText("Corner shop");
  expect(connection.sentBatches).toEqual([]);
  expect((await storedDiagram(page)).name).toBe("Online shop");

  // Nothing asks about leaving: a dialog would be dismissed, and the page would stay.
  await updateBanner(page).getByRole("button", { name: "Reload" }).click();
  await expect(updateBanner(page)).toHaveCount(0);
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expect(title(page)).toHaveText("Corner shop");
  await expect(status(page)).toHaveText(/^saved /);
  await expect(page.getByTestId("recovery-offer")).toHaveCount(0);
  await expect.poll(() => keptChangeCount(page)).toBe(0);
});
