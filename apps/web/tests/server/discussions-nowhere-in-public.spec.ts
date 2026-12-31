// Discussions stay inside the editor (DS-07.4), against the real binary: the shared view, its docs and
// versions and both embeds have none of them, for a visitor and for the owner. No canvas thread either
// (DS-13.5).
import type { Page } from "@playwright/test";

import { expectEmbed } from "../e2e/embed-pages";
import { docsHeading } from "../e2e/docs-public-pages";
import { expectFrameMessage, openConnectWindow, signInTitle } from "../e2e/private-embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { expectVersionPage } from "../e2e/version-pages";
import { pins, startCanvasThreadThroughApi } from "./canvas-thread-steps";
import { badgeOf, badgesShortcut } from "./discussion-badge-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { discussionRows, openDiscussionsTab, startDiscussionThroughApi } from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** What the page asked of discussions, and the files of the panel it loaded, from now on. */
function followDiscussions(page: Page): {
  requests: string[];
  panelFiles: () => Promise<string[]>;
} {
  const requests: string[] = [];
  const scripts: Promise<{ path: string; text: string }>[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && pathname.includes("/discussions")) {
      requests.push(`${request.method()} ${pathname}`);
    }
  });
  page.on("response", (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.endsWith(".js")) {
      const text = response.text().catch(() => "");
      scripts.push(text.then((content) => ({ path: pathname, text: content })));
    }
  });
  return {
    requests,
    panelFiles: async () =>
      (await Promise.all(scripts))
        .filter(({ text }) => /data-discussions-panel|data-thread-(bubble|pin)/.test(text))
        .map(({ path }) => path),
  };
}

async function expectNoDiscussions(page: Page): Promise<void> {
  const parts = page.locator(
    "[data-discussions-panel], [data-discussion-row], [data-discussion-thread], [data-discussion-badge], [data-thread-pin], [data-thread-tool], [data-thread-bubble]",
  );
  const words = page.getByText(/discuss|\bthreads?\b/i);
  const named = page.locator(
    '[aria-label*="iscuss"], [title*="iscuss"], [aria-label*="hread"], [title*="hread"]',
  );
  const expectNone = async () => {
    await expect(parts).toHaveCount(0);
    await expect(words).toHaveCount(0);
    await expect(named).toHaveCount(0);
  };
  await expectNone();
  for (const key of ["ControlOrMeta+;", "ControlOrMeta+Shift+;", badgesShortcut, "c"]) {
    await page.keyboard.press(key);
    await expectNone();
  }
  const table = page.locator("[data-table-node] .table-header").first();
  if ((await table.count()) > 0) {
    await table.click({ button: "right" });
    await expectNone();
    await page.keyboard.press("Escape");
  }
}

for (const visitorKind of ["a visitor", "the signed-in owner"]) {
  test(`DS-07.4 the shared view, its docs and versions and both embeds have no discussions for ${visitorKind}`, async ({
    page,
    browser,
    server,
  }) => {
    await storeOnlineShop(page);
    const threadId = await startDiscussionThroughApi(page.request, "Why two totals?", {
      kind: "table",
      id: "orders",
    });
    const canvasThreadId = await startCanvasThreadThroughApi(
      page.request,
      "Which currency?",
      { kind: "table", id: "orders" },
      { x: 200, y: 130 },
    );
    const tagged = await page.request.post(`/api/diagrams/${onlineShopId}/versions`, {
      data: { name: "First draft", note: "", revision: 1 },
    });
    expect(tagged.status()).toBe(201);
    const { version_id: versionId } = (await tagged.json()) as { version_id: string };
    const shareId = await shareOnlineShop(page.request);

    const isOwner = visitorKind === "the signed-in owner";
    const visitor = isOwner ? page : await openVisitorPage(browser, server.origin);
    const followed = followDiscussions(visitor);

    // The link to a discussion, or to a canvas thread, leads to none here.
    for (const linkedId of [threadId, canvasThreadId]) {
      await visitor.goto(`/s/${shareId}?discussion=${linkedId}`);
      await expectSharedView(visitor, "Online shop");
      await expectNoDiscussions(visitor);
    }

    await visitor.goto(`/s/${shareId}/docs/orders`);
    await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();
    await expectNoDiscussions(visitor);

    await visitor.goto(`/s/${shareId}/versions/${versionId}`);
    await expectVersionPage(visitor, "First draft");
    await expectNoDiscussions(visitor);

    await visitor.goto(`/embed/${shareId}`);
    await expectEmbed(visitor.mainFrame(), "Online shop");
    await expectNoDiscussions(visitor);

    await visitor.goto(`/embed/${shareId}/docs/orders`);
    await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();
    await expectNoDiscussions(visitor);

    await visitor.goto(`/embed/d/${onlineShopId}`);
    await expectFrameMessage(visitor.mainFrame(), signInTitle);
    if (isOwner) {
      const connectWindow = await openConnectWindow(visitor, visitor.mainFrame());
      await expect.poll(() => connectWindow.isClosed()).toBe(true);
      await expectEmbed(visitor.mainFrame(), "Online shop");
    }
    await expectNoDiscussions(visitor);

    await visitor.waitForLoadState("networkidle");
    expect(followed.requests).toEqual([]);
    expect(await followed.panelFiles()).toEqual([]);

    if (isOwner) {
      // The editor has both, so what is looked for above is the right thing.
      await openOnlineShop(page);
      await expect(badgeOf(page, "orders")).toBeAttached();
      await expect(pins(page)).toHaveCount(1);
      await openDiscussionsTab(page);
      await expect(discussionRows(page)).toHaveCount(1);
      expect(followed.requests).not.toEqual([]);
      expect(await followed.panelFiles()).not.toEqual([]);
    }
  });
}
