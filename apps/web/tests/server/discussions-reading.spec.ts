// When a discussion counts as read (DS-03.5) against the real binary: open, its newest message in view
// and the page visible. The page is a member of the shop's team; `request` is the team's owner.
import type { Page } from "@playwright/test";

import { shareShopWithMember } from "./access-steps";
import { member, signInPage } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  answerThroughApi,
  discussionRow,
  discussionsAddress,
  discussionsPanel,
  goBackToList,
  messageShown,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const unreadDot = (page: Page, text: string) =>
  discussionRow(page, text).locator("[data-unread-dot]");
const messageList = (page: Page) =>
  discussionsPanel(page).getByRole("group", { name: "Messages", exact: true });

/** The marks of single discussions that the page sends from now on, answered or not. */
function recordMarks(page: Page): string[] {
  const marks: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (request.method() === "PUT" && /\/discussions\/[^/]+\/read$/.test(pathname)) {
      marks.push(pathname);
    }
  });
  return marks;
}

/** Gives the page the time in which it would have marked what it shows. */
async function waitForPossibleMarks(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
}

/** Opens the tab before anything is written: what is there at the first look counts as read. */
async function openEmptyList(page: Page): Promise<void> {
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect(discussionsPanel(page)).toContainText("No open discussions.");
}

/** The page becomes visible again, which reads what shows anew. */
const comeBack = (page: Page) => setPageVisibility(page, "visible");

test("DS-03.5 only an opened discussion is read, and also in the person's other browser", async ({
  page,
  request,
  browser,
  server,
}) => {
  await shareShopWithMember(page, request, "view");
  await openEmptyList(page);
  const otherPage = await openVisitorPage(browser, server.origin);
  await signInPage(otherPage, member);
  await openEmptyList(otherPage);

  await startDiscussionThroughApi(request, "Why two totals?");
  await startDiscussionThroughApi(request, "Not opened");
  const marks = recordMarks(page);
  await comeBack(page);
  await comeBack(otherPage);
  for (const reader of [page, otherPage]) {
    await expect(unreadDot(reader, "Why two totals?")).toBeVisible();
    await expect(unreadDot(reader, "Not opened")).toBeVisible();
  }
  // To be in the list is not to be read.
  await waitForPossibleMarks(page);
  expect(marks).toEqual([]);

  const marked = page.waitForResponse((response) => response.url().endsWith("/read"));
  await openDiscussion(page, "Why two totals?");
  expect((await marked).status()).toBe(204);
  await goBackToList(page);
  await expect(unreadDot(page, "Why two totals?")).toHaveCount(0);
  await expect(unreadDot(page, "Not opened")).toBeVisible();
  expect(marks).toHaveLength(1);

  await comeBack(otherPage);
  await expect(unreadDot(otherPage, "Why two totals?")).toHaveCount(0);
  await expect(unreadDot(otherPage, "Not opened")).toBeVisible();
  await otherPage.context().close();
});

test("DS-03.5 what one person has read stays unread for another", async ({ page, request }) => {
  await shareShopWithMember(page, request, "comment");
  await openEmptyList(page);
  // The owner looks for the first time too, before anything is there.
  expect((await request.get(`${discussionsAddress}?status=open`)).status()).toBe(200);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await answerThroughApi(request, threadId, "One is a copy.");
  await answerThroughApi(page.request, threadId, "Which one?");
  await comeBack(page);
  // Both wrote after the other, and an own message marks nothing.
  await expect(unreadDot(page, "Why two totals?")).toBeVisible();
  const marked = page.waitForResponse((response) => response.url().endsWith("/read"));
  await openDiscussion(page, "Why two totals?");
  expect((await marked).status()).toBe(204);

  const isUnreadFor = async (reader: typeof request) => {
    const answer = await reader.get(`${discussionsAddress}?status=open`);
    const { threads } = (await answer.json()) as { threads: { is_unread: boolean }[] };
    return threads.map((thread) => thread.is_unread);
  };
  expect(await isUnreadFor(page.request)).toEqual([false]);
  expect(await isUnreadFor(request)).toEqual([true]);
});

test("DS-03.5 in a hidden page nothing is read until it is visible again", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await openEmptyList(page);
  await startDiscussionThroughApi(request, "Why two totals?");
  await comeBack(page);
  const marks = recordMarks(page);
  await setPageVisibility(page, "hidden");
  await openDiscussion(page, "Why two totals?");
  await waitForPossibleMarks(page);
  expect(marks).toEqual([]);

  await comeBack(page);
  await expect.poll(() => marks.length).toBe(1);
  await goBackToList(page);
  await expect(unreadDot(page, "Why two totals?")).toHaveCount(0);
});

test("DS-03.5 a new message below what is in view is read once it is scrolled to", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await openEmptyList(page);
  const threadId = await startDiscussionThroughApi(request, "Why two totals?");
  for (let number = 1; number <= 30; number += 1) {
    await answerThroughApi(request, threadId, `Reason ${number}`);
  }
  await comeBack(page);
  const marks = recordMarks(page);
  await openDiscussion(page, "Why two totals?");
  // It opens at its end.
  await expect(messageShown(page, "Reason 30")).toBeInViewport();
  await expect.poll(() => marks.length).toBe(1);

  await messageList(page).evaluate((list) => (list.scrollTop = 0));
  await expect(messageShown(page, "Reason 30")).not.toBeInViewport();
  await answerThroughApi(request, threadId, "One more");
  await comeBack(page);
  await expect(messageShown(page, "One more")).toBeAttached();
  await waitForPossibleMarks(page);
  expect(marks).toHaveLength(1);

  await messageList(page).evaluate((list) => (list.scrollTop = list.scrollHeight));
  await expect.poll(() => marks.length).toBe(2);
  await goBackToList(page);
  await expect(unreadDot(page, "Why two totals?")).toHaveCount(0);
});

test("DS-03.5 a mark that did not get through goes out again at the next reading", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await openEmptyList(page);
  await startDiscussionThroughApi(request, "Why two totals?");
  await comeBack(page);
  const marks = recordMarks(page);
  let isFirst = true;
  await page.route("**/discussions/*/read", async (route) => {
    if (isFirst) {
      isFirst = false;
      await route.abort();
    } else {
      await route.fallback();
    }
  });
  await openDiscussion(page, "Why two totals?");
  await expect.poll(() => marks.length).toBe(1);
  // The person asked for nothing, so nothing is said.
  await expect(discussionsPanel(page).getByRole("alert")).toHaveCount(0);

  const marked = page.waitForResponse((response) => response.url().endsWith("/read"));
  await comeBack(page);
  expect((await marked).status()).toBe(204);
  await goBackToList(page);
  await expect(unreadDot(page, "Why two totals?")).toHaveCount(0);
});

test("DS-03.6 Mark all as read clears what was shown, and leaves what came in since", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  const connection = await followLiveConnection(page);
  await openEmptyList(page);
  await startDiscussionThroughApi(request, "Why two totals?");
  await startDiscussionThroughApi(request, "Who is in here?");
  await comeBack(page);
  await expect(unreadDot(page, "Why two totals?")).toBeVisible();
  await expect(unreadDot(page, "Who is in here?")).toBeVisible();
  // Not on the page yet when the button is pressed, since the page is not told of it.
  await expect.poll(() => connection.hasJoined()).toBe(true);
  connection.holdAnswers();
  await startDiscussionThroughApi(request, "Just now");

  await panelButton(page, "Mark all as read").click();
  await expect(unreadDot(page, "Just now")).toBeVisible();
  await expect(unreadDot(page, "Why two totals?")).toHaveCount(0);
  await expect(unreadDot(page, "Who is in here?")).toHaveCount(0);
  connection.releaseAnswers();

  await panelButton(page, "Mark all as read").click();
  await expect(unreadDot(page, "Just now")).toHaveCount(0);
  await expect(panelButton(page, "Mark all as read")).toBeDisabled();
});
