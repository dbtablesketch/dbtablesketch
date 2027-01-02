// The editor behind a proxy that takes no WebSocket (RT-07.7), against the real binary: it saves whole
// diagrams as before live editing, says once that the changes of others show only after a reload,
// and is live again at the next load.
import type { Page } from "@playwright/test";

import {
  isOnlineShopSave,
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  pageInAnotherBrowser,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { recordWholeSaves } from "./live-steps";
import { startProxyWithoutSockets, type ProxyWithoutSockets } from "./proxy-without-sockets";
import { expect, test as serverTest } from "./server-fixture";

const test = serverTest.extend<{ socketlessProxy: ProxyWithoutSockets }>({
  socketlessProxy: async ({ server }, use) => {
    const proxy = await startProxyWithoutSockets(server.origin);
    await use(proxy);
    await proxy.close();
  },
});

/** How many tries there are before the editor gives up. */
const tryCount = 3;

const status = (page: Page) => page.getByTestId("saved-state");
const title = (page: Page) => page.getByTestId("editor-title");
const notice = (page: Page) =>
  page.locator("[data-sonner-toast]").filter({
    hasText: "Live editing is not available. You see the changes of others after a reload.",
  });

/** Waits for the notice and closes it, so that another one would be a second one. */
async function closeNotice(page: Page): Promise<void> {
  await expect(notice(page)).toHaveCount(1);
  await notice(page).getByRole("button", { name: "Close toast" }).click();
  await expect(notice(page)).toHaveCount(0);
}

test("RT-07.7 behind a proxy without WebSockets changes are saved whole, with one notice", async ({
  page,
  browser,
  socketlessProxy: proxy,
}) => {
  await openOnlineShopFromServer(page);
  const proxiedPage = await pageInAnotherBrowser(browser, proxy.origin);
  const wholeSaves = recordWholeSaves(proxiedPage);
  await openOnlineShop(proxiedPage);
  await closeNotice(proxiedPage);
  expect(proxy.refusedCount()).toBe(tryCount);

  // Autosave as the diagram's setting says, over the revision that was loaded.
  const firstSave = proxiedPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(proxiedPage, "Corner shop");
  expect((await firstSave).status()).toBe(200);
  await expect(status(proxiedPage)).toHaveText(/^saved /);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  expect(wholeSaves).toHaveLength(1);
  await expect(title(page)).toHaveText("Corner shop");
  await expect(notice(proxiedPage)).toHaveCount(0);
  expect(proxy.refusedCount()).toBe(tryCount);
  await proxiedPage.context().close();
});

test("RT-07.7 behind a proxy without WebSockets a save meets somebody else's change, and loading it again gives no second notice", async ({
  page,
  browser,
  socketlessProxy: proxy,
}) => {
  // Two editors, and twice the tries of a WebSocket; the second half needs the reload of the first.
  test.slow();
  await openOnlineShopFromServer(page);
  const proxiedPage = await pageInAnotherBrowser(browser, proxy.origin);
  await openOnlineShop(proxiedPage);
  await closeNotice(proxiedPage);

  // Somebody else's change is not seen, so the next save meets it, as SV-06.10 says.
  await renameDiagram(page, "Village shop");
  await expect(status(page)).toHaveText(/^saved /);
  await expect(title(proxiedPage)).toHaveText("Online shop");
  const refusedSave = proxiedPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(proxiedPage, "Market shop");
  expect((await refusedSave).status()).toBe(409);
  const question = proxiedPage.getByRole("dialog", { name: "Saved somewhere else" });
  await question.getByRole("button", { name: "Reload" }).click();
  await expect(title(proxiedPage)).toHaveText("Village shop");

  // Loading it again tried again, and the person knows already.
  await expect.poll(() => proxy.refusedCount()).toBe(2 * tryCount);
  const lastSave = proxiedPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(proxiedPage, "Harbour shop");
  expect((await lastSave).status()).toBe(200);
  await expect(status(proxiedPage)).toHaveText(/^saved /);
  expect(await storedDiagram(page)).toEqual({ revision: 3, name: "Harbour shop" });
  await expect(notice(proxiedPage)).toHaveCount(0);
  expect(proxy.refusedCount()).toBe(2 * tryCount);
  await proxiedPage.context().close();
});

test("RT-07.7 the next load is live again once the proxy takes WebSockets", async ({
  page,
  browser,
  socketlessProxy: proxy,
}) => {
  await openOnlineShopFromServer(page);
  const proxiedPage = await pageInAnotherBrowser(browser, proxy.origin);
  await openOnlineShop(proxiedPage);
  await closeNotice(proxiedPage);
  proxy.letSocketsThrough();
  // Not by itself, since the diagram is saved whole now.
  const wholeSave = proxiedPage.waitForResponse(isOnlineShopSave);
  await renameDiagram(proxiedPage, "Corner shop");
  expect((await wholeSave).status()).toBe(200);
  await expect(status(proxiedPage)).toHaveText(/^saved /);

  await proxiedPage.reload();
  await expect(title(proxiedPage)).toHaveText("Corner shop");
  const wholeSaves = recordWholeSaves(proxiedPage);
  await expect(title(page)).toHaveText("Corner shop");
  await renameDiagram(page, "Village shop");
  await expect(title(proxiedPage)).toHaveText("Village shop");
  await renameDiagram(proxiedPage, "Harbour shop");
  await expect(title(page)).toHaveText("Harbour shop");
  await expect(status(proxiedPage)).toHaveText(/^saved /);
  expect(wholeSaves).toEqual([]);
  await expect(notice(proxiedPage)).toHaveCount(0);
  await proxiedPage.context().close();
});

test("RT-07.7 somebody who may only look is told nothing", async ({
  page,
  browser,
  socketlessProxy: proxy,
}) => {
  await openOnlineShopFromServer(page);
  const proxiedPage = await pageInAnotherBrowser(browser, proxy.origin);
  // The person's level as the server answers it, whoever they are.
  await proxiedPage.route(
    (url) => url.pathname === `/api/diagrams/${onlineShopId}`,
    async (route) => {
      const answer = await route.fetch();
      const body = (await answer.json()) as Record<string, unknown>;
      await route.fulfill({ response: answer, json: { ...body, access: "view" } });
    },
  );
  await openOnlineShop(proxiedPage);
  await expect.poll(() => proxy.refusedCount()).toBe(tryCount);
  await expect(notice(proxiedPage)).toHaveCount(0);
  await proxiedPage.context().close();
});
