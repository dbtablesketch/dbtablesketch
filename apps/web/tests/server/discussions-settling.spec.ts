// Resolving a discussion in the editor against the real binary (DS-04): who and when, Reopen, Undo for
// 10 seconds, an answer that opens it again, and Ctrl/Cmd+Z, which leaves discussions alone.
import type { Page } from "@playwright/test";

import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { openOnlineShop, openOnlineShopFromServer, renameDiagram } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  discussionRow,
  discussionRows,
  discussionsAddress,
  discussionsPanel,
  goBackToList,
  listTab,
  messageShown,
  messagesShown,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
  storedStatus,
  storedTexts,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const title = (page: Page) => page.getByTestId("editor-title");
const resolvedBy = (page: Page) => discussionsPanel(page).locator("[data-resolved-by]");
const answerReopens = "Your reply opens this discussion again.";

test("DS-04.1 a resolved discussion moves to Resolved with who and when, and Reopen moves it back", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await answerThroughApi(page.request, threadId, "One is a copy.");
  await startDiscussionThroughApi(page.request, "Still open");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  await panelButton(page, "Resolve").click();
  await expect(resolvedBy(page)).toContainText(`Resolved by ${admin.name}`);
  await expect(resolvedBy(page).locator("time")).toBeVisible();
  await expect(messagesShown(page)).toHaveCount(2);
  expect(await storedStatus(page.request, threadId)).toBe("resolved");

  await panelButton(page, "Back").click();
  await expect(discussionRows(page)).toHaveCount(1);
  await expect(discussionRow(page, "Still open")).toBeVisible();
  await listTab(page, "Resolved").click();
  await expect(discussionRows(page)).toHaveCount(1);
  await openDiscussion(page, "Why two totals?");
  await expect(resolvedBy(page)).toContainText(`Resolved by ${admin.name}`);
  await expect(messagesShown(page)).toHaveCount(2);

  // Undo was only offered where it was resolved.
  await expect(panelButton(page, "Undo")).toHaveCount(0);
  await panelButton(page, "Reopen").click();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(resolvedBy(page)).toHaveCount(0);
  expect(await storedStatus(page.request, threadId)).toBe("open");
  await panelButton(page, "Back").click();
  await expect(discussionsPanel(page)).toContainText("No resolved discussions.");
  await listTab(page, "Open").click();
  await expect(discussionRows(page)).toHaveCount(2);
  expect(await storedTexts(page.request, threadId)).toEqual(["Why two totals?", "One is a copy."]);
});

test("DS-04.4 after Resolve the discussion stays with Undo, and Ctrl/Cmd+Z undoes only the diagram", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await renameDiagram(page, "Corner shop");
  await expect(title(page)).toHaveText("Corner shop");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  const statusRequests: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && request.url().endsWith("/status")) {
      statusRequests.push(request.postData() ?? "");
    }
  });

  await panelButton(page, "Resolve").click();
  await expect(panelButton(page, "Undo")).toBeVisible();
  await expect(messageShown(page, "Why two totals?")).toBeVisible();

  await page.keyboard.press("ControlOrMeta+z");
  await expect(title(page)).toHaveText("Online shop");
  // And once more, with nothing of the diagram left to undo.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(resolvedBy(page)).toBeVisible();
  expect(await storedStatus(page.request, threadId)).toBe("resolved");
  expect(statusRequests).toHaveLength(1);

  await panelButton(page, "Undo").click();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(resolvedBy(page)).toHaveCount(0);
  expect(await storedStatus(page.request, threadId)).toBe("open");
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(title(page)).toHaveText("Corner shop");
  expect(await storedStatus(page.request, threadId)).toBe("open");
  expect(statusRequests).toHaveLength(2);
});

test("DS-04.4 Undo is offered for 10 seconds, then Reopen stands in its place", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  await page.clock.install();
  await panelButton(page, "Resolve").click();
  await expect(panelButton(page, "Undo")).toBeVisible();
  // The clock also goes on by itself, so this stays well below the 10 seconds.
  await page.clock.runFor(5_000);
  await expect(panelButton(page, "Undo")).toBeVisible();
  await page.clock.runFor(5_000);
  await expect(panelButton(page, "Undo")).toHaveCount(0);
  await expect(panelButton(page, "Reopen")).toBeVisible();
  expect(await storedStatus(page.request, threadId)).toBe("resolved");
});

test("DS-04.2 an answer opens a resolved discussion again, and the field says so before", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  await expect(discussionsPanel(page)).not.toContainText(answerReopens);
  await panelButton(page, "Resolve").click();
  await expect(answerField(page)).toHaveAccessibleDescription(answerReopens);
  await answerField(page).fill("One more thing.");
  expect(await storedStatus(page.request, threadId)).toBe("resolved");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "One more thing.")).toBeVisible();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(panelButton(page, "Undo")).toHaveCount(0);
  await expect(discussionsPanel(page)).not.toContainText(answerReopens);
  expect(await storedStatus(page.request, threadId)).toBe("open");

  await goBackToList(page);
  await expect(discussionRow(page, "Why two totals?")).toContainText("1 reply");
});

test("DS-04.2 when somebody else answers right after Resolve the discussion shows as open", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(request, "Why two totals?");
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, "Why two totals?");
  // The answer is stored after the status, and before the page hears of either.
  await page.route(`**${discussionsAddress}/${threadId}/status`, async (route) => {
    const response = await route.fetch();
    await answerThroughApi(request, threadId, "Wait, one more.");
    await route.fulfill({ response });
  });
  await panelButton(page, "Resolve").click();
  await expect(messageShown(page, "Wait, one more.")).toBeVisible();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(resolvedBy(page)).toHaveCount(0);
  await expect(panelButton(page, "Undo")).toHaveCount(0);
  expect(await storedStatus(page.request, threadId)).toBe("open");
});

test("DS-04.1 everybody sees who resolved a discussion", async ({ page, request }) => {
  await shareShopWithMember(page, request, "view");
  const threadId = await startDiscussionThroughApi(request, "Why two totals?");
  const resolved = await request.put(`${discussionsAddress}/${threadId}/status`, {
    data: { status: "resolved" },
  });
  expect(resolved.status()).toBe(200);
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await listTab(page, "Resolved").click();
  await openDiscussion(page, "Why two totals?");
  await expect(resolvedBy(page)).toContainText(`Resolved by ${admin.name}`);
  await expect(resolvedBy(page)).not.toContainText(member.name);
  await expect(panelButton(page, "Reopen")).toHaveCount(0);
});
