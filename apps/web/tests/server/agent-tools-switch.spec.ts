// Who gets no tools for an agent on a server (MC-08.7), against the real binary: nobody once the
// admin has turned the API off, and never a page that only shows a shared diagram.
import type { APIRequestContext, Page } from "@playwright/test";

import {
  browserWithTools,
  expectTool,
  followToolCode,
  giveTestTool,
  hasBrowserTools,
  listedToolNames,
  whenPrefetched,
} from "../e2e/agent-tools-pages";
import { expectEmbed } from "../e2e/embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { onlineShopId, onlineShopText, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

async function setApiOpen(admin: APIRequestContext, isOpen: boolean): Promise<void> {
  const answer = await admin.put("/api/instance/settings", { data: { api_open: isOpen } });
  expect(answer.status()).toBe(200);
}

/** The page is loaded, has the browser's API and neither a tool nor any of the tools' code. */
async function expectNothingOffered(
  page: Page,
  scriptsWithToolCode: () => Promise<string[]>,
): Promise<void> {
  await page.waitForLoadState("networkidle");
  expect(await hasBrowserTools(page)).toBe(true);
  expect(await listedToolNames(page)).toEqual([]);
  expect(await scriptsWithToolCode()).toEqual([]);
}

/** Every address is loaded in turn, and none of them gives the page a tool. */
async function expectNoToolsAt(page: Page, addresses: string[]): Promise<void> {
  await giveTestTool(page);
  const scriptsWithToolCode = followToolCode(page);
  for (const address of addresses) {
    await page.goto(address);
    await whenPrefetched(page);
    await expectNothingOffered(page, scriptsWithToolCode);
  }
}

// A test for each person, since every page is loaded until nothing more comes.
test("MC-08.7 with the API turned off by the admin a signed-in person gets no tool, and with it on again they do", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await setApiOpen(page.request, false);
  await expectNoToolsAt(page, ["/", "/tools", `/d/${onlineShopId}`]);

  await setApiOpen(page.request, true);
  await openOnlineShop(page);
  await expectTool(page, "get_schema");
});

test("MC-08.7 with the API turned off by the admin a visitor gets no tool, and with it on again they do", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await setApiOpen(page.request, false);
  const visitor = await openVisitorPage(browser, server.origin);
  await expectNoToolsAt(visitor, ["/draw", "/tools"]);

  await setApiOpen(page.request, true);
  await visitor.goto("/draw");
  await expectTool(visitor, "open_schema");
  await visitor.context().close();
});

async function storeSnapshot(admin: APIRequestContext): Promise<string> {
  const snapshot = await admin.post("/api/snapshots", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(snapshot.status()).toBe(201);
  return ((await snapshot.json()) as { snapshot_id: string }).snapshot_id;
}

const expectDrawnShop = (visitor: Page) => expectSharedView(visitor, "Online shop");

for (const { name, addressOf, expectDrawn } of [
  {
    name: "a shared view",
    addressOf: async (admin: APIRequestContext) => `/s/${await shareOnlineShop(admin)}`,
    expectDrawn: expectDrawnShop,
  },
  {
    name: "an embed",
    addressOf: async (admin: APIRequestContext) => `/embed/${await shareOnlineShop(admin)}`,
    expectDrawn: (visitor: Page) => expectEmbed(visitor.mainFrame(), "Online shop"),
  },
  {
    name: "a snapshot",
    addressOf: async (admin: APIRequestContext) => `/snapshot/${await storeSnapshot(admin)}`,
    expectDrawn: expectDrawnShop,
  },
]) {
  test(`MC-08.7 ${name} offers nothing`, async ({ page, browser, server }) => {
    await storeOnlineShop(page);
    const address = await addressOf(page.request);
    const visitor = await openVisitorPage(browser, server.origin);
    await giveTestTool(visitor);
    const scriptsWithToolCode = followToolCode(visitor);
    await visitor.goto(address);
    await expectDrawn(visitor);
    await expectNothingOffered(visitor, scriptsWithToolCode);
    await visitor.context().close();
  });
}
