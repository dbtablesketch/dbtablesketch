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
  testToolName,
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
  await expectTool(page, testToolName);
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
  await expectTool(visitor, testToolName);
  await visitor.context().close();
});

test("MC-08.7 a shared view, an embed and a snapshot offer nothing", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  const snapshot = await page.request.post("/api/snapshots", {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(snapshot.status()).toBe(201);
  const { snapshot_id: snapshotId } = (await snapshot.json()) as { snapshot_id: string };

  const visitor = await openVisitorPage(browser, server.origin);
  await giveTestTool(visitor);
  const scriptsWithToolCode = followToolCode(visitor);
  await visitor.goto(`/s/${shareId}`);
  await expectSharedView(visitor, "Online shop");
  await expectNothingOffered(visitor, scriptsWithToolCode);
  await visitor.goto(`/embed/${shareId}`);
  await expectEmbed(visitor.mainFrame(), "Online shop");
  await expectNothingOffered(visitor, scriptsWithToolCode);
  await visitor.goto(`/snapshot/${snapshotId}`);
  await expectSharedView(visitor, "Online shop");
  await expectNothingOffered(visitor, scriptsWithToolCode);
  await visitor.context().close();
});
