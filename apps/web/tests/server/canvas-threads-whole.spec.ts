// The whole way of a canvas thread against the real binary (DS-11 to DS-13), with three people who have the
// diagram open: a member starts it on a table, a guest answers and mentions them, the owner moves the table,
// the member resolves it, and the owner opens it again from the Threads tab. Nobody reloads.
import { boxOf, card, waitUntilStill } from "../e2e/canvas-behavior-pages";
import { member } from "./account-steps";
import {
  bubble,
  bubbleButton,
  bubbleMessage,
  bubbleReply,
  distanceFrom,
  expectBubbleBesidePin,
  expectStillOn,
  newThreadField,
  openPin,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  storedCanvasThreads,
  threadRow,
  threadsPanel,
  threadTool,
} from "./canvas-thread-steps";
import { orders } from "./discussed-shop";
import { storedStatus, storedTexts } from "./discussion-steps";
import { openForGuest, openForMemberAndAdmin } from "./presence-steps";
import { expect, test } from "./server-fixture";
import { cleo } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";
const pinOnOrders = /^Thread by Bea Member about table orders/;

test("DS-11.1 DS-11.2 DS-12.2 DS-12.4 DS-12.5 DS-13.1 a member asks at a table, a guest answers, the table moves, and the owner opens the resolved thread again", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { adminPage: ownerPage, memberId } = await openForMemberAndAdmin(people, "comment");
  const guestPage = await openForGuest(people);
  for (const reader of [page, ownerPage, guestPage]) {
    await reader.emulateMedia({ reducedMotion: "reduce" });
    await reader.keyboard.press("Shift+1");
    await expect(card(reader, "orders")).toBeInViewport();
  }

  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  const table = await boxOf(card(page, "orders"));
  await page.mouse.click(table.x + table.width / 2, table.y + table.height / 2);
  await expect(bubble(page)).toContainText("orders");
  await newThreadField(page).fill(question);
  await bubbleButton(page, "Send").click();
  await expect(bubbleMessage(page, question)).toBeVisible();
  await page.keyboard.press("Escape");
  const [started] = await storedCanvasThreads(request);
  expect(started?.anchor).toEqual(orders);
  const threadId = started?.id ?? "";

  await openPin(guestPage, pinOnOrders);
  await bubbleReply(guestPage).focus();
  await guestPage.keyboard.type("One is a copy, @Bea");
  await expect(guestPage.getByRole("option", { name: member.name, exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await guestPage.keyboard.press("Enter");
  await guestPage.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessage(guestPage, "One is a copy")).toContainText(cleo.name);

  const pin = pinNamed(page, pinOnOrders);
  await expect(pin).toHaveAccessibleName(/, 1 reply, unread$/);
  await openPin(page, pinOnOrders);
  const mention = bubbleMessage(page, "One is a copy").locator("[data-mention]");
  await expect(mention).toHaveText(`@${member.name}`);
  await expect(mention).toHaveAttribute("data-mention", "reader");

  const distance = await distanceFrom(card(page, "orders"), pin);
  const place = await boxOf(card(ownerPage, "orders"));
  await ownerPage.mouse.move(place.x + 40, place.y + 2);
  await ownerPage.mouse.down();
  await ownerPage.mouse.move(place.x + 40, place.y - 100, { steps: 6 });
  await ownerPage.mouse.up();
  await expect.poll(async () => (await boxOf(card(page, "orders"))).y).toBeLessThan(table.y - 60);
  await waitUntilStill(card(page, "orders"));
  await expectStillOn(card(page, "orders"), pin, distance, "after the owner moved the table");
  await expectBubbleBesidePin(page, pin, "after the owner moved the table");
  // The table went, and the pin's place on it is the same.
  expect((await storedCanvasThreads(request))[0]).toMatchObject({
    anchor: orders,
    pin: started?.pin,
  });

  await bubbleButton(page, "Resolve").click();
  await expect(bubble(page)).toContainText(`Resolved by ${member.name}`);
  await expect(bubble(guestPage)).toContainText(`Resolved by ${member.name}`);
  await expect(pinNamed(ownerPage, pinOnOrders)).toHaveAccessibleName(/, resolved, unread$/);

  await openThreadsTab(ownerPage);
  await expect(threadsPanel(ownerPage)).toContainText("No open threads.");
  await threadsPanel(ownerPage).getByRole("tab", { name: "Resolved", exact: true }).click();
  await expect(threadRow(ownerPage, question)).toContainText("orders");
  await openThreadInTab(ownerPage, question);
  await threadsPanel(ownerPage).getByRole("button", { name: "Reopen", exact: true }).click();
  for (const reader of [page, guestPage]) {
    await expect(bubbleButton(reader, "Resolve")).toBeVisible();
    await expect(pinNamed(reader, pinOnOrders)).toHaveAccessibleName(/, 1 reply$/);
  }
  expect(await storedStatus(request, threadId)).toBe("open");
  const [first, answer] = await storedTexts(request, threadId);
  expect(first).toBe(question);
  expect(answer?.trim()).toBe(`One is a copy, @{${memberId}}`);
  await Promise.all([ownerPage, guestPage].map((reader) => reader.context().close()));
});
