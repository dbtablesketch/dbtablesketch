// Canvas threads without a mouse (DS-11.5, DS-12.1 to DS-12.3), as DS-02.7 has it for the panel, against
// the real binary: from the table to a resolved thread, where the focus is after each step, what a screen
// reader hears, and axe on the pins, the bubble and the new field.
import type { Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import { waitUntilStill } from "./api-token-steps";
import { tabTo } from "./assistant-steps";
import {
  aimedPin,
  bubble,
  bubbleButton,
  bubbleMessage,
  bubbleMessages,
  bubbleReply,
  newPin,
  newThreadField,
  openPin,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  startCanvasThreadThroughApi,
  storedCanvasThreads,
  threadsPanel,
  threadTool,
} from "./canvas-thread-steps";
import { storeOnlineShop } from "./diagram-steps";
import { openWholeShop, orders, users } from "./discussed-shop";
import { answerThroughApi, resolveThroughApi, storedStatus, storedTexts } from "./discussion-steps";
import { followLiveConnection } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const sendKey = "ControlOrMeta+Enter";
const question = "Who is in here?";
const placeOnTable = { x: 60, y: 80 };
const free = { kind: "diagram" } as const;
const placeOnCanvas = { x: 300, y: -60 };
const pinOnUsers = /^Thread by Ada Admin about table users/;
const pinOnOrders = /^Thread by Ada Admin about table orders/;
const freePin = /^Thread by Ada Admin on the canvas/;

/** What Tab reaches a table by. */
const tableStop = (page: Page, tableId: string) =>
  page.locator(`.svelte-flow__node[data-id="${tableId}"]`);

async function expectNoViolationsOnCanvas(page: Page, where: string): Promise<void> {
  await waitUntilStill(page);
  const { violations } = await new AxeBuilder({ page })
    .include('[data-editor-region="canvas"]')
    .analyze();
  expect(violations, `${where}: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
}

test("DS-11.5 DS-12.1 DS-12.2 DS-12.3 with the keyboard alone a thread is put, answered, resolved and opened again", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  await tableStop(page, "users").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  await expect(aimedPin(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(newThreadField(page)).toBeFocused();
  await page.keyboard.type(question);
  // Escape does nothing to text.
  await page.keyboard.press("Escape");
  await expect(newThreadField(page)).toHaveValue(question);
  await page.keyboard.press(sendKey);
  await expect(bubbleMessage(page, question)).toBeVisible();
  await expect(bubble(page)).toBeFocused();
  const [stored] = await storedCanvasThreads(page.request);
  expect(stored?.anchor).toEqual(users);
  const threadId = stored?.id ?? "";

  await tabTo(page, bubbleReply(page));
  await page.keyboard.type("Everybody who buys.");
  await page.keyboard.press("Escape");
  await expect(bubbleReply(page)).toHaveValue("Everybody who buys.");
  await page.keyboard.press(sendKey);
  await expect(bubbleMessages(page)).toHaveCount(2);
  await expect(bubbleReply(page)).toBeFocused();
  await expect(bubbleReply(page)).toHaveValue("");
  await expect.poll(() => storedTexts(page.request, threadId)).toHaveLength(2);

  const pin = pinNamed(page, pinOnUsers);
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);
  await expect(pin).toBeFocused();
  await expect(pin).toHaveAccessibleName(/, 1 reply$/);

  await page.keyboard.press("Enter");
  await expect(bubble(page)).toBeFocused();
  await tabTo(page, bubbleButton(page, "Resolve"));
  await page.keyboard.press("Enter");
  await expect(bubbleButton(page, "Undo")).toBeFocused();
  expect(await storedStatus(page.request, threadId)).toBe("resolved");
  await page.keyboard.press("Escape");
  await expect(pin).toBeFocused();
  await expect(pin).toHaveAccessibleName(/, 1 reply, resolved$/);

  await page.keyboard.press("Enter");
  await expect(bubble(page)).toContainText(`Resolved by ${admin.name}`);
  // Undo becomes Reopen after 10 seconds.
  await tabTo(page, bubble(page).getByRole("button", { name: /^(Undo|Reopen)$/ }));
  await page.keyboard.press("Enter");
  await expect(bubbleButton(page, "Resolve")).toBeFocused();
  expect(await storedStatus(page.request, threadId)).toBe("open");
  await tabTo(page, bubbleButton(page, "Close"));
  await page.keyboard.press("Enter");
  await expect(pin).toBeFocused();
  await expect(pin).toHaveAccessibleName(/, 1 reply$/);
});

test("DS-11.5 with the focus on a pin C and Enter put a new one, and open none", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, question, users, placeOnTable);
  await openWholeShop(page);
  await openPin(page, pinOnUsers);
  await page.keyboard.press("Escape");
  await expect(pinNamed(page, pinOnUsers)).toBeFocused();
  await page.keyboard.press("c");
  await expect(aimedPin(page)).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(pinNamed(page, pinOnUsers)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(newThreadField(page)).toBeFocused();
  await expect(newPin(page)).toBeVisible();
  await page.keyboard.type("And this one?");
  await page.keyboard.press(sendKey);
  await expect(bubbleMessage(page, "And this one?")).toBeVisible();
  expect(await storedCanvasThreads(page.request)).toHaveLength(2);
});

test("DS-12.1 Tab goes from the tables through the pins to the canvas's tools, and back", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, "Why two totals?", orders, placeOnTable);
  await startCanvasThreadThroughApi(page.request, "Returns go here.", free, placeOnCanvas);
  await openWholeShop(page);
  await expect(pinNamed(page, freePin)).toBeVisible();
  // The last table in reading order.
  await tableStop(page, "customer_loyalty_program_memberships").focus();
  await tabTo(page, pinNamed(page, pinOnOrders));
  await page.keyboard.press("Tab");
  await expect(pinNamed(page, freePin)).toBeFocused();
  await tabTo(page, threadTool(page));
  await expect(async () => {
    await page.keyboard.press("Shift+Tab");
    await expect(pinNamed(page, freePin)).toBeFocused({ timeout: 200 });
  }).toPass();
  await page.keyboard.press("Shift+Tab");
  await expect(pinNamed(page, pinOnOrders)).toBeFocused();
});

test("DS-12.4 a message that comes into the open bubble is announced once, also with the tab open", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const connection = await followLiveConnection(page);
  await openWholeShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  const threadId = await startCanvasThreadThroughApi(request, question, users, placeOnTable);
  await openThreadsTab(page);
  await openThreadInTab(page, question);
  await openPin(page, pinOnUsers);

  await answerThroughApi(request, threadId, "Everybody who buys.");
  await expect(bubble(page).locator("[data-thread-announcement]")).toHaveText(
    `${admin.name}: Everybody who buys.`,
  );
  await expect(threadsPanel(page)).toContainText("Everybody who buys.");
  await expect(threadsPanel(page).locator("[data-thread-announcement]")).toHaveText("");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-12.1 axe finds nothing in a pin, a bubble and the new field in ${colorScheme}`, async ({
    page,
    request,
  }) => {
    await shareShopWithMember(page, request, "comment");
    await openWholeShop(page);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    // What is there at the first look would count as read.
    await startCanvasThreadThroughApi(request, question, users, placeOnTable);
    await startCanvasThreadThroughApi(request, "Returns go here.", free, placeOnCanvas);
    const resolvedId = await startCanvasThreadThroughApi(request, "Why?", orders, placeOnTable);
    await resolveThroughApi(request, resolvedId);
    await expect(pinNamed(page, pinOnUsers)).toHaveAccessibleName(/unread$/);
    await expect(pinNamed(page, pinOnOrders)).toHaveAccessibleName(/resolved/);
    await expectNoViolationsOnCanvas(page, "the pins");

    await openPin(page, pinOnUsers);
    await expectNoViolationsOnCanvas(page, "an open thread");
    // It can lie over the other pin.
    await page.keyboard.press("Escape");
    await openPin(page, pinOnOrders);
    await expect(bubble(page)).toContainText(`Resolved by ${admin.name}`);
    await expectNoViolationsOnCanvas(page, "a resolved thread");
    await page.keyboard.press("Escape");

    await page.keyboard.press("c");
    await expect(aimedPin(page)).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(newPin(page)).toBeVisible();
    await expectNoViolationsOnCanvas(page, "the new field");
    await page.keyboard.type(question);
    await expect(bubbleButton(page, "Send")).toBeEnabled();
    await expectNoViolationsOnCanvas(page, "the new field with text");
  });
}
