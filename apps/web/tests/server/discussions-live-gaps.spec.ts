// What a page has missed of the discussions it finds by the count (RT-03.3), against the real binary:
// messages of the server are dropped on their way, or the connection is lost. Then the panel and the
// badges are compared with a page of the same person that was loaded just now.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { newObjectId } from "../../src/lib/core/object-ids";
import { header } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { member, signInPage } from "./account-steps";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import {
  answerThroughApi,
  attachThroughApi,
  discussionRow,
  discussionsAddress,
  discussionsPanel,
  messageShown,
  messagesShown,
  openDiscussion,
  openDiscussionsTab,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { followLiveConnection, type FollowedConnection } from "./live-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const orders = { kind: "table", id: "orders" } as const;
const users = { kind: "table", id: "users" } as const;

/** What the panel, the badges and the tab say, without how long ago something was. */
function discussionsShown(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll(
        "[data-discussion-row], [data-discussion-message], [data-discussed-object], " +
          "[data-resolved-by], [data-discussion-badge], [role=tab]",
      ),
    ]
      .map((element) => {
        const copy = element.cloneNode(true) as Element;
        for (const time of copy.querySelectorAll("time")) {
          time.remove();
        }
        const words = copy.textContent.replaceAll(/\s+/g, " ").trim();
        return `${element.getAttribute("data-discussion-badge") ?? ""} ${element.getAttribute("aria-label") ?? ""} ${words}`;
      })
      .toSorted(),
  );
}

/** All of the shop in view, so its badges are drawn. */
async function showWholeShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Shift+1");
  await expect(header(page, "orders")).toBeInViewport();
}

/** The member's page with its connection followed, and the member in another browser. */
async function openTwice(
  page: Page,
  request: APIRequestContext,
  browser: Browser,
  origin: string,
): Promise<{ connection: FollowedConnection; freshPage: Page }> {
  await shareShopWithMember(page, request, "view");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await showWholeShop(page);
  await openDiscussionsTab(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const freshPage = await openVisitorPage(browser, origin);
  await signInPage(freshPage, member);
  return { connection, freshPage };
}

/** Loads the shop anew in the other browser, with this discussion open or else the list. */
async function expectAsReloaded(page: Page, freshPage: Page, openedId: string | null) {
  if (openedId === null) {
    await openOnlineShop(freshPage);
    await showWholeShop(freshPage);
    await openDiscussionsTab(freshPage);
  } else {
    // By its link, since a resolved one is not in the list.
    await freshPage.goto(`/d/${onlineShopId}?discussion=${openedId}`);
    await expect(messagesShown(freshPage).first()).toBeVisible();
    await showWholeShop(freshPage);
  }
  await expect
    .poll(async () => ({
      shown: await discussionsShown(page),
      isAsReloaded:
        JSON.stringify(await discussionsShown(page)) ===
        JSON.stringify(await discussionsShown(freshPage)),
    }))
    .toMatchObject({ isAsReloaded: true });
}

/** What happens in three discussions, one kind after the other. */
function changesOfEachKind(request: APIRequestContext, threadIds: string[]) {
  const answerIds = new Map(threadIds.map((threadId) => [threadId, newObjectId()]));
  const addressOf = (threadId: string) => `${discussionsAddress}/${threadId}`;
  const answerAddress = (threadId: string) =>
    `${addressOf(threadId)}/messages/${answerIds.get(threadId)}`;
  const inEach = (change: (threadId: string) => Promise<unknown>) => async () => {
    for (const threadId of threadIds) {
      await change(threadId);
    }
  };
  return {
    started: inEach((threadId) =>
      startDiscussionThroughApi(request, `Beside ${threadIds.indexOf(threadId)}`, users),
    ),
    answered: inEach((threadId) =>
      request.post(`${addressOf(threadId)}/messages`, {
        data: { message_id: answerIds.get(threadId), text: "One is a copy." },
      }),
    ),
    changed: inEach((threadId) =>
      request.put(answerAddress(threadId), { data: { text: "One is a view." } }),
    ),
    "attached elsewhere": inEach((threadId) => attachThroughApi(request, threadId, users)),
    resolved: inEach((threadId) => resolveThroughApi(request, threadId)),
    reopened: inEach((threadId) =>
      request.put(`${addressOf(threadId)}/status`, { data: { status: "open" } }),
    ),
    "message deleted": inEach((threadId) => request.delete(answerAddress(threadId))),
    "discussion deleted": inEach((threadId) => request.delete(addressOf(threadId))),
  };
}

for (const what of ["the list", "an open discussion"]) {
  test(`RT-03.3 after three dropped events of each kind ${what} is as after a reload`, async ({
    page,
    request,
    browser,
    server,
  }) => {
    test.setTimeout(180_000);
    const { connection, freshPage } = await openTwice(page, request, browser, server.origin);
    const threadIds: string[] = [];
    for (const text of ["Question 1", "Question 2", "Question 3"]) {
      threadIds.push(await startDiscussionThroughApi(request, text, orders));
    }
    const lastId = await startDiscussionThroughApi(request, "The one that is told", orders);
    await expect(discussionRow(page, "The one that is told")).toBeVisible();
    const openedId = what === "the list" ? null : threadIds[0]!;
    if (openedId !== null) {
      await openDiscussion(page, "Question 1");
    }
    for (const [kind, change] of Object.entries(changesOfEachKind(request, threadIds))) {
      await test.step(kind, async () => {
        const droppedCount = connection.droppedDiscussionCount();
        connection.dropDiscussions(true);
        await change();
        await expect
          .poll(() => connection.droppedDiscussionCount())
          .toBeGreaterThanOrEqual(droppedCount + 3);
        connection.dropDiscussions(false);
        // The next event has a count that is too high.
        await answerThroughApi(request, lastId, `After ${kind}`);
        if (openedId !== null && kind === "discussion deleted") {
          await expect(discussionsPanel(page)).toContainText(
            "This discussion does not exist anymore.",
          );
        } else {
          await expectAsReloaded(page, freshPage, openedId);
        }
      });
    }
    await freshPage.context().close();
  });
}

test("RT-03.3 what happened while the connection was lost is there once it is back", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { connection, freshPage } = await openTwice(page, request, browser, server.origin);
  const threadId = await startDiscussionThroughApi(request, "Why two totals?", orders);
  await openDiscussion(page, "Why two totals?");
  connection.loseNetwork();
  await answerThroughApi(request, threadId, "One is a copy.");
  await attachThroughApi(request, threadId, users);
  await startDiscussionThroughApi(request, "Who is in here?", users);
  // Nothing tells the page of it meanwhile.
  await page.waitForTimeout(500);
  await expect(messageShown(page, "One is a copy.")).toHaveCount(0);

  await connection.comeOnline();
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  await expectAsReloaded(page, freshPage, threadId);
  await freshPage.context().close();
});
