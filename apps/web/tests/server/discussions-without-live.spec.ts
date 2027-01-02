// Discussions where no live connection can be opened (RT-03.8), against the real binary behind a proxy
// that refuses `Upgrade`: the page looks for news itself, while it is visible.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { header } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { member, signInPage } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import { badgeOf } from "./discussion-badge-steps";
import {
  answerThroughApi,
  discussionRow,
  discussionsAddress,
  discussionsPanel,
  messageShown,
  openDiscussion,
  openDiscussionsTab,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { startProxyWithoutSockets, type ProxyWithoutSockets } from "./proxy-without-sockets";
import { expect, test as serverTest } from "./server-fixture";
import { openVisitorPage, setPageVisibility } from "./sharing-steps";

const test = serverTest.extend<{ socketlessProxy: ProxyWithoutSockets }>({
  socketlessProxy: async ({ server }, use) => {
    const proxy = await startProxyWithoutSockets(server.origin);
    await use(proxy);
    await proxy.close();
  },
});

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const users = { kind: "table", id: "users" } as const;

/** RT-03.8: the longest that something new may take to show. */
const longestWait = 30_000;

/** The paths of the discussions' requests that the page sends from now on. */
function recordReads(page: Page): string[] {
  const reads: string[] = [];
  page.on("request", (sent) => {
    const { pathname } = new URL(sent.url());
    if (sent.method() === "GET" && pathname.startsWith(discussionsAddress)) {
      reads.push(pathname);
    }
  });
  return reads;
}

/**
 * The member's page behind the proxy, with the tab open and the three tries to connect over. `prepare`
 * has the page before the diagram is opened.
 */
async function openBehindProxy(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  proxy: ProxyWithoutSockets,
  prepare: (proxiedPage: Page) => Promise<void> = async () => undefined,
): Promise<Page> {
  await shareShopWithMember(page, request, "view");
  const proxiedPage = await openVisitorPage(browser, proxy.origin);
  await proxiedPage.setViewportSize({ width: 1600, height: 1000 });
  await proxiedPage.emulateMedia({ reducedMotion: "reduce" });
  await signInPage(proxiedPage, member);
  await prepare(proxiedPage);
  await openOnlineShop(proxiedPage);
  await proxiedPage.keyboard.press("Shift+1");
  await expect(header(proxiedPage, "orders")).toBeInViewport();
  await openDiscussionsTab(proxiedPage);
  await expect.poll(() => proxy.refusedCount()).toBe(3);
  return proxiedPage;
}

test("RT-03.8 without a WebSocket new messages show within 30 seconds, in the panel and on the badges", async ({
  page,
  request,
  browser,
  socketlessProxy,
}) => {
  test.setTimeout(150_000);
  const proxiedPage = await openBehindProxy(page, request, browser, socketlessProxy);
  const threadId = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await expect(discussionRow(proxiedPage, "Why two totals?")).toBeVisible({ timeout: longestWait });
  await expect(badgeOf(proxiedPage, "orders")).toBeVisible();

  await openDiscussion(proxiedPage, "Why two totals?");
  await answerThroughApi(request, threadId, "One is a copy.");
  await startDiscussionThroughApi(request, "Who is in here?", users);
  await expect(messageShown(proxiedPage, "One is a copy.")).toBeVisible({ timeout: longestWait });
  await expect(badgeOf(proxiedPage, "users")).toBeVisible();
  await proxiedPage.context().close();
});

test("RT-03.8 a look asks for the numbers alone while nothing is new, and a hidden page for nothing", async ({
  page,
  request,
  browser,
  socketlessProxy,
}) => {
  const proxiedPage = await openBehindProxy(page, request, browser, socketlessProxy, (opened) =>
    opened.clock.install(),
  );
  // The first look reads what shows too, since nothing told it the count before.
  const firstLook = proxiedPage.waitForResponse(
    (response) => new URL(response.url()).pathname === discussionsAddress,
  );
  await proxiedPage.clock.runFor(longestWait);
  await firstLook;
  await proxiedPage.waitForTimeout(300);
  const reads = recordReads(proxiedPage);
  await proxiedPage.clock.runFor(longestWait);
  await expect.poll(() => reads.length).toBeGreaterThan(0);
  await proxiedPage.waitForTimeout(300);
  expect(new Set(reads)).toEqual(new Set([`${discussionsAddress}/summary`]));

  await setPageVisibility(proxiedPage, "hidden");
  reads.length = 0;
  await startDiscussionThroughApi(request, "Why two totals?", orders);
  await proxiedPage.clock.runFor(10 * longestWait);
  await proxiedPage.waitForTimeout(300);
  expect(reads).toEqual([]);

  await setPageVisibility(proxiedPage, "visible");
  await expect(discussionRow(proxiedPage, "Why two totals?")).toBeVisible();
  await proxiedPage.context().close();
});

test("RT-03.8 a page with a live connection looks for nothing by itself", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await page.clock.install();
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await startDiscussionThroughApi(request, "Why two totals?", orders);
  await expect(discussionRow(page, "Why two totals?")).toBeVisible();
  await page.waitForTimeout(300);
  const reads = recordReads(page);
  await page.clock.runFor(3 * longestWait);
  await page.waitForTimeout(300);
  expect(reads).toEqual([]);
  await expect(discussionsPanel(page)).toContainText("Why two totals?");
});
