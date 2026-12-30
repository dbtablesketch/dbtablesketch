// Proposals stay inside the editor (D30), against the real binary: the shared view, its docs and versions
// and both embeds have none of them, for a visitor and for the owner, and neither has a diagram of the
// playground. The static build is in
// `tests/e2e/proposals-static.spec.ts`.
import type { Page } from "@playwright/test";

import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import { docsHeading } from "../e2e/docs-public-pages";
import { expectEmbed } from "../e2e/embed-pages";
import { expectFrameMessage, openConnectWindow, signInTitle } from "../e2e/private-embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { expectVersionPage } from "../e2e/version-pages";
import { admin } from "./account-steps";
import { makePersonalTokenThroughApi } from "./api-token-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { openProposalsTab, proposalRows, sendProposal } from "./proposal-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** What the page asked of proposals, and whether it loaded the panel's code, from now on. */
function followProposals(page: Page): { requests: string[]; hasPanelCode: () => Promise<boolean> } {
  const requests: string[] = [];
  const scripts: Promise<string>[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && pathname.includes("/proposals")) {
      requests.push(`${request.method()} ${pathname}`);
    }
  });
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) {
      scripts.push(response.text().catch(() => ""));
    }
  });
  return {
    requests,
    hasPanelCode: async () =>
      (await Promise.all(scripts)).some((script) => script.includes("data-proposals-panel")),
  };
}

async function expectNoProposalsHere(page: Page): Promise<void> {
  await expect(page.locator("[data-proposals-panel], [data-change-review]")).toHaveCount(0);
  await expect(page.getByText(/proposal/i)).toHaveCount(0);
  await expect(page.locator('[aria-label*="roposal"], [title*="roposal"]')).toHaveCount(0);
}

for (const visitorKind of ["a visitor", "the signed-in owner"]) {
  test(`PR-02.5 the shared view, its docs and versions and both embeds have no proposals for ${visitorKind}`, async ({
    page,
    browser,
    server,
  }) => {
    await storeOnlineShop(page);
    const token = await makePersonalTokenThroughApi(
      page.request,
      "Schema script",
      admin.password,
      "read_write",
    );
    const proposalId = await sendProposal(server.origin, token, "Add the day of birth");
    const tagged = await page.request.post(`/api/diagrams/${onlineShopId}/versions`, {
      data: { name: "First draft", note: "", revision: 1 },
    });
    expect(tagged.status()).toBe(201);
    const { version_id: versionId } = (await tagged.json()) as { version_id: string };
    const shareId = await shareOnlineShop(page.request);

    const isOwner = visitorKind === "the signed-in owner";
    const visitor = isOwner ? page : await openVisitorPage(browser, server.origin);
    const followed = followProposals(visitor);

    // The link to a proposal leads to none here.
    await visitor.goto(`/s/${shareId}?proposal=${proposalId}`);
    await expectSharedView(visitor, "Online shop");
    await expectNoProposalsHere(visitor);

    await visitor.goto(`/s/${shareId}/docs/orders`);
    await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();
    await expectNoProposalsHere(visitor);

    await visitor.goto(`/s/${shareId}/versions/${versionId}`);
    await expectVersionPage(visitor, "First draft");
    await expectNoProposalsHere(visitor);

    await visitor.goto(`/embed/${shareId}?proposal=${proposalId}`);
    await expectEmbed(visitor.mainFrame(), "Online shop");
    await expectNoProposalsHere(visitor);

    await visitor.goto(`/embed/d/${onlineShopId}?proposal=${proposalId}`);
    await expectFrameMessage(visitor.mainFrame(), signInTitle);
    if (isOwner) {
      const connectWindow = await openConnectWindow(visitor, visitor.mainFrame());
      await expect.poll(() => connectWindow.isClosed()).toBe(true);
      await expectEmbed(visitor.mainFrame(), "Online shop");
    }
    await expectNoProposalsHere(visitor);

    await visitor.waitForLoadState("networkidle");
    expect(followed.requests).toEqual([]);
    expect(await followed.hasPanelCode()).toBe(false);

    if (isOwner) {
      // The editor has them, so what is looked for above is the right thing.
      await openOnlineShop(page);
      await openProposalsTab(page);
      await expect(proposalRows(page)).toHaveCount(1);
      expect(followed.requests).not.toEqual([]);
      expect(await followed.hasPanelCode()).toBe(true);
    }
  });
}

test("PR-02.5 a diagram of the playground has no proposals", async ({ page }) => {
  await storeOnlineShop(page);
  const followed = followProposals(page);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await expectNoProposalsHere(page);
  expect(followed.requests).toEqual([]);
  expect(await followed.hasPanelCode()).toBe(false);
});
