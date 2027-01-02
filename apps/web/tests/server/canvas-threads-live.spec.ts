// Canvas threads while two people have the diagram open (DS-12.4), against the real binary: what one of
// them writes shows on the pin and in an open bubble of the other's, who goes on typing. The page is a
// member of the shop's team, `request` is the team's owner.
import type { APIRequestContext, Page } from "@playwright/test";

import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import {
  bubble,
  bubbleMessage,
  bubbleMessages,
  bubbleReply,
  openPin,
  openThreadsTab,
  pinNamed,
  pins,
  startCanvasThreadThroughApi,
  threadRow,
  threadRows,
  threadsTab,
} from "./canvas-thread-steps";
import { openWholeShop, orders } from "./discussed-shop";
import {
  answerThroughApi,
  discussionsAddress,
  discussionsTab,
  resolveThroughApi,
} from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { openForMemberAndAdmin } from "./presence-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";
const placeOnOrders = { x: 60, y: 80 };
const pinOnOrders = /^Thread by Ada Admin about table orders/;
/** From the server's answer to whoever wrote until it shows for the other one, as RT-03.1 has it. */
const atOnce = { timeout: 1_000 };

/** The whole shop in view for the member, whose page is told of what others do. */
async function openLive(page: Page, request: APIRequestContext): Promise<void> {
  await shareShopWithMember(page, request, "comment");
  const connection = await followLiveConnection(page);
  await openWholeShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
}

test("DS-12.4 a thread, an answer and a resolve by somebody else show on the pin", async ({
  page,
  request,
}) => {
  await openLive(page, request);
  const threadId = await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  const pin = pinNamed(page, pinOnOrders);
  await expect(pin).toHaveAccessibleName(/, no replies, unread$/, atOnce);
  await openPin(page, pinOnOrders);
  await expect(pin).toHaveAccessibleName(/, no replies$/);
  await page.keyboard.press("Escape");

  await answerThroughApi(request, threadId, "One is a copy.");
  await expect(pin).toHaveAccessibleName(/, 1 reply, unread$/, atOnce);
  await resolveThroughApi(request, threadId);
  await expect(pin).toHaveAccessibleName(/, 1 reply, resolved, unread$/, atOnce);
  await expect(pin.locator("[data-resolved-sign]")).toBeVisible();
});

test("DS-12.4 an open bubble takes in what somebody else does, and typed text stays", async ({
  page,
  request,
}) => {
  await openLive(page, request);
  const threadId = await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  await openPin(page, pinOnOrders);
  await bubbleReply(page).focus();
  await page.keyboard.type("One of them");

  await answerThroughApi(request, threadId, "One is a copy.");
  await expect(bubbleMessage(page, "One is a copy.")).toContainText(admin.name, atOnce);
  await expect(bubbleMessage(page, "One is a copy.")).toBeInViewport();
  // It was seen, so it counts as read.
  await expect(pinNamed(page, pinOnOrders)).toHaveAccessibleName(/, 1 reply$/);
  await resolveThroughApi(request, threadId);
  await expect(bubble(page)).toContainText(`Resolved by ${admin.name}`, atOnce);
  await expect(bubble(page)).toContainText("Your reply opens this thread again.");
  await expect(bubbleReply(page)).toBeFocused();
  await page.keyboard.type(" is old");
  await expect(bubbleReply(page)).toHaveValue("One of them is old");

  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessages(page)).toHaveCount(3);
  await expect(bubble(page)).not.toContainText("Resolved by");
});

test("DS-12.4 a thread that somebody else deletes says so in the open bubble, and its text can be copied", async ({
  page,
  request,
}) => {
  await openLive(page, request);
  const threadId = await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  await openPin(page, pinOnOrders);
  await bubbleReply(page).fill("One of them is old");
  expect((await request.delete(`${discussionsAddress}/${threadId}`)).status()).toBe(204);
  await expect(bubble(page)).toContainText(`${admin.name} deleted this thread.`, atOnce);
  // The pin is gone, and the bubble stays where it was.
  await expect(pins(page)).toHaveCount(0);
  await expect(bubbleReply(page)).toHaveValue("One of them is old");
  await expect(bubble(page).getByRole("button", { name: "Copy text" })).toBeVisible();
  await bubble(page).getByRole("button", { name: "Close" }).click();
  await expect(bubble(page)).toHaveCount(0);
});

test("DS-12.4 DS-12.5 the Threads tab and its number follow, and the other tab is not touched", async ({
  page,
  request,
}) => {
  await openLive(page, request);
  await openThreadsTab(page);
  const first = await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  await startCanvasThreadThroughApi(
    request,
    "Returns go here.",
    { kind: "diagram" },
    { x: 300, y: -60 },
  );
  await expect(threadRows(page)).toHaveCount(2, atOnce);
  await expect(threadRows(page).first()).toContainText("Returns go here.");
  await expect(threadsTab(page)).toHaveAccessibleName(/^Threads\s*2\s*unread$/, atOnce);
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await answerThroughApi(request, first, "One is a copy.");
  await expect(threadRows(page).first()).toContainText(question, atOnce);
  await expect(threadRow(page, question)).toContainText("1 reply");
  await resolveThroughApi(request, first);
  await expect(threadRow(page, question)).toHaveCount(0, atOnce);
});

test("DS-12.4 two people talk on the canvas without a panel or a reload", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "comment");
  await Promise.all([page, adminPage].map((reader) => reader.keyboard.press("Shift+1")));
  await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  await openPin(page, pinOnOrders);
  await openPin(adminPage, pinOnOrders);
  await bubbleReply(page).fill("One is a copy.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessage(adminPage, "One is a copy.")).toBeVisible();
  await bubbleReply(adminPage).fill("Then drop it.");
  await adminPage.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessage(page, "Then drop it.")).toBeVisible();
  await adminPage.context().close();
});
