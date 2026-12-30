// Applying a proposal behind a proxy that takes no WebSocket (PR-04.8, RT-07.7), against the real binary:
// the changes made here are saved first, and the diagram is loaded again after it. `request` is the
// owner of the shop's team, who works behind the proxy, and the page is a member beside it.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { card } from "../e2e/canvas-behavior-pages";
import { applyChanges, changeReview, expectReview, reviewNotice } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import {
  applyAddress,
  expectStored,
  openReview,
  proposeWishlists,
  readState,
  title,
  versionBefore,
  wishlistsCard,
} from "./applied-proposal-steps";
import {
  onlineShopId,
  openOnlineShop,
  pageInAnotherBrowser,
  renameDiagram,
  storedDiagram,
  turnAutosaveOff,
} from "./diagram-steps";
import { startProxyWithoutSockets, type ProxyWithoutSockets } from "./proxy-without-sockets";
import { expect, test as serverTest } from "./server-fixture";

const test = serverTest.extend<{ socketlessProxy: ProxyWithoutSockets }>({
  socketlessProxy: async ({ server }, use) => {
    const proxy = await startProxyWithoutSockets(server.origin);
    await use(proxy);
    await proxy.close();
  },
});

test.use({ viewport: { width: 1600, height: 1000 } });

const question = (page: Page) => page.getByRole("dialog", { name: "Apply this proposal?" });
const answer = (page: Page, name: string) =>
  question(page).getByRole("button", { name, exact: true });
const editorTitle = (page: Page) => page.getByTestId("editor-title");

/** The owner's editor behind the proxy, with a new name that is not saved and the review open. */
async function openReviewBehindProxy(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origins: { server: string; proxy: string },
): Promise<{ proxiedPage: Page; proposalId: string }> {
  await shareShopWithMember(page, request, "edit");
  const proposalId = await proposeWishlists(request, origins.server);
  const proxiedPage = await pageInAnotherBrowser(browser, origins.proxy);
  await proxiedPage.setViewportSize({ width: 1600, height: 1000 });
  await proxiedPage.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(proxiedPage);
  const notice = proxiedPage
    .locator("[data-sonner-toast]")
    .filter({ hasText: "Live editing is not available." });
  await notice.getByRole("button", { name: "Close toast" }).click();
  await turnAutosaveOff(proxiedPage);
  await renameDiagram(proxiedPage, "Corner shop");
  await openReview(proxiedPage);
  return { proxiedPage, proposalId };
}

test("PR-04.8 it asks, saves what is unsaved, applies and loads the diagram again", async ({
  page,
  request,
  browser,
  server,
  socketlessProxy: proxy,
}) => {
  const { proxiedPage, proposalId } = await openReviewBehindProxy(page, request, browser, {
    server: server.origin,
    proxy: proxy.origin,
  });
  await applyChanges(proxiedPage).click();
  await expect(question(proxiedPage)).toContainText("not saved yet are saved first");
  await expect(question(proxiedPage)).toContainText(`restore the version "${versionBefore}"`);
  await answer(proxiedPage, "Cancel").click();
  await expect(question(proxiedPage)).toHaveCount(0);
  await expectReview(proxiedPage, title);
  await expect(reviewNotice(proxiedPage)).toBeEmpty();
  expect(await readState(request, proposalId)).toBe("open");
  expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });

  await applyChanges(proxiedPage).click();
  await answer(proxiedPage, "Save and apply").click();
  await expect(changeReview(proxiedPage)).toHaveCount(0);
  await expect(wishlistsCard(proxiedPage)).toBeVisible();
  await expect(card(proxiedPage, "coupons")).toHaveCount(0);
  await expect(editorTitle(proxiedPage)).toHaveText("Corner shop");
  await expect(proxiedPage.getByTestId("saved-state")).toHaveText(/^saved /);
  await expectStored(page, true);
  // The save is one revision and the proposal the next, and the version is of the first.
  expect(await storedDiagram(page)).toEqual({ revision: 3, name: "Corner shop" });
  const versions = await request.get(`/api/diagrams/${onlineShopId}/versions`);
  expect(await versions.json()).toMatchObject([{ name: versionBefore, revision: 2 }]);

  // There is no undo step, as the question said, and the next change is saved over what was loaded.
  await proxiedPage.keyboard.press("ControlOrMeta+z");
  await renameDiagram(proxiedPage, "Village shop");
  await proxiedPage.keyboard.press("ControlOrMeta+s");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 4, name: "Village shop" });
  await expectStored(page, true);
  await proxiedPage.context().close();
});

test("PR-04.8 a diagram that was saved somewhere else asks what the save asks, and nothing is applied", async ({
  page,
  request,
  browser,
  server,
  socketlessProxy: proxy,
}) => {
  const { proxiedPage, proposalId } = await openReviewBehindProxy(page, request, browser, {
    server: server.origin,
    proxy: proxy.origin,
  });
  await openOnlineShop(page);
  await renameDiagram(page, "Village shop");
  await expect.poll(() => storedDiagram(page)).toEqual({ revision: 2, name: "Village shop" });

  await applyChanges(proxiedPage).click();
  await answer(proxiedPage, "Save and apply").click();
  const conflict = proxiedPage.getByRole("dialog", { name: "Saved somewhere else" });
  await expect(conflict).toBeVisible();
  expect(await readState(request, proposalId)).toBe("open");
  await expectStored(page, false);

  await conflict.getByRole("button", { name: "Reload" }).click();
  await expect(changeReview(proxiedPage)).toHaveCount(0);
  await expect(editorTitle(proxiedPage)).toHaveText("Village shop");
  expect((await storedDiagram(page)).revision).toBe(2);
  await proxiedPage.context().close();
});

test("PR-04.8 a failure after the save says what was done, and Apply works after it", async ({
  page,
  request,
  browser,
  server,
  socketlessProxy: proxy,
}) => {
  const { proxiedPage, proposalId } = await openReviewBehindProxy(page, request, browser, {
    server: server.origin,
    proxy: proxy.origin,
  });
  await proxiedPage.route(applyAddress, (route) => route.abort());
  await applyChanges(proxiedPage).click();
  await answer(proxiedPage, "Save and apply").click();
  await expect(reviewNotice(proxiedPage)).toHaveText(
    "Your changes were saved. The server could not be reached.",
  );
  expect(await readState(request, proposalId)).toBe("open");
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
  await expectStored(page, false);

  await proxiedPage.unroute(applyAddress);
  await applyChanges(proxiedPage).click();
  // Nothing is unsaved any more.
  await expect(question(proxiedPage)).not.toContainText("saved first");
  await answer(proxiedPage, "Apply").click();
  await expect(changeReview(proxiedPage)).toHaveCount(0);
  await expect(wishlistsCard(proxiedPage)).toBeVisible();
  await expectStored(page, true);
  expect((await storedDiagram(page)).revision).toBe(3);
  await proxiedPage.context().close();
});
