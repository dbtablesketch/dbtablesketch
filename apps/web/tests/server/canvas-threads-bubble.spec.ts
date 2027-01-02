// A canvas thread in the bubble beside its pin (DS-12.1 to DS-12.3) against the real binary. The page is a
// member of the shop's team, `request` is the team's owner. The design preview has the look of it in
// canvas-threads-preview.spec.ts, and two people at once are in canvas-threads-live.spec.ts.
import type { APIRequestContext, Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { emptyCanvasPoint } from "../e2e/canvas-behavior-pages";
import { readClipboardText } from "../e2e/clipboard-steps";
import { shareShopWithMember, type Level } from "./access-steps";
import { admin, member } from "./account-steps";
import { followAttacks, imageText, readTracesOfAttacks } from "./attack-steps";
import { foreignPartsIn, nameAuthors, storeShopWithTables } from "./thread-attack-steps";
import {
  bubble,
  bubbleButton,
  bubbleMessage,
  bubbleMessages,
  bubbleReply,
  canvas,
  expectBubbleBesidePin,
  newThreadField,
  openPin,
  openThreadInTab,
  openThreadsTab,
  pinNamed,
  pins,
  rightPanel,
  startCanvasThreadThroughApi,
  threadsPanel,
  threadsTab,
  threadTool,
} from "./canvas-thread-steps";
import { onlineShopId, storeOnlineShop } from "./diagram-steps";
import { openWholeShop, orders } from "./discussed-shop";
import { zoomTo } from "./discussion-badge-steps";
import { answerThroughApi, storedStatus, storedTexts } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";
const placeOnOrders = { x: 60, y: 80 };
const pinOnOrders = /^Thread by Ada Admin about table orders/;

/** The whole shop in view for the member, and then a thread of the admin's on `orders`. */
async function openWithThread(
  page: Page,
  request: APIRequestContext,
  level: Level = "comment",
): Promise<string> {
  await shareShopWithMember(page, request, level);
  await openWholeShop(page);
  // What is there at the first look would count as read.
  const threadId = await startCanvasThreadThroughApi(request, question, orders, placeOnOrders);
  await expect(pinNamed(page, pinOnOrders)).toBeVisible();
  return threadId;
}

test("DS-12.1 a click and Enter open the thread beside its pin, and the right panel stays as it was", async ({
  page,
  request,
}) => {
  const threadId = await openWithThread(page, request);
  await answerThroughApi(request, threadId, "One is a copy.");
  const pin = pinNamed(page, pinOnOrders);
  await expect(pin).toHaveAccessibleName("Thread by Ada Admin about table orders, 1 reply, unread");
  await expect(pin).toHaveText("AA");
  await expect(pin.locator("[data-unread-dot]")).toBeVisible();
  await expect(pin).toHaveAttribute("aria-expanded", "false");

  await pin.click();
  await expect(bubbleMessages(page)).toHaveCount(2);
  await expect(bubble(page)).toHaveAccessibleName("Thread by Ada Admin");
  await expect(bubble(page)).toBeFocused();
  await expect(bubble(page).locator("[data-discussed-object=table]")).toContainText("orders");
  await expect(pin).toHaveAttribute("aria-expanded", "true");
  await expect(rightPanel(page).getByRole("tab", { selected: true })).toHaveText(/^Issues/);
  // The table under the pin is not selected.
  await expect(page.locator('.svelte-flow__node[data-id="orders"]')).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  // DS-12.4: it is read now.
  await expect(pin).toHaveAccessibleName("Thread by Ada Admin about table orders, 1 reply");
  await page.keyboard.press("Escape");
  await expect(bubble(page)).toHaveCount(0);

  await rightPanel(page).getByRole("button", { name: "Close the right panel" }).click();
  await expect(rightPanel(page)).toHaveCount(0);
  await pin.focus();
  await page.keyboard.press("Enter");
  await expect(bubbleMessage(page, question)).toBeVisible();
  await expect(rightPanel(page)).toHaveCount(0);
});

test("DS-12.1 of the threads at one spot one is chosen", async ({ page, request }) => {
  await shareShopWithMember(page, request, "comment");
  const spot = { x: 300, y: -60 };
  await startCanvasThreadThroughApi(request, "Returns go here.", { kind: "diagram" }, spot);
  await startCanvasThreadThroughApi(page.request, "Refunds too.", { kind: "diagram" }, spot);
  await openWholeShop(page);
  await pinNamed(page, /^2 threads here/).click();
  await expect(bubble(page).locator("[data-gathered-thread]")).toHaveCount(2);
  await bubble(page)
    .getByRole("button", { name: new RegExp(`^${member.name}`) })
    .click();
  await expect(bubbleMessage(page, "Refunds too.")).toBeVisible();
  await expect(bubble(page)).toBeFocused();
});

test("DS-12.1 a thread that was just put opens where its field was", async ({ page }) => {
  await storeOnlineShop(page);
  await openWholeShop(page);
  await page.keyboard.press("c");
  await expect(threadTool(page)).toHaveAttribute("aria-pressed", "true");
  const spot = await emptyCanvasPoint(page);
  await page.mouse.click(spot.x, spot.y);
  await newThreadField(page).fill("Returns go here.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(bubbleMessage(page, "Returns go here.")).toBeVisible();
  await expect(bubble(page)).toBeFocused();
  const pin = pinNamed(page, "Thread by Ada Admin on the canvas, no replies");
  await expect(pin).toHaveAttribute("aria-expanded", "true");
  await expectBubbleBesidePin(page, pin, "after Send");
  await page.keyboard.press("Escape");
  await expect(pin).toBeFocused();
});

test("DS-12.2 everything of a thread is done in the bubble, and shows in the Threads tab at once", async ({
  page,
  request,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const threadId = await openWithThread(page, request);
  await openThreadsTab(page);
  await openThreadInTab(page, question);
  await openPin(page, pinOnOrders);
  const panel = threadsPanel(page);

  // The list of people is over the bubble's edge and not cut off by it.
  await bubbleReply(page).focus();
  await page.keyboard.type("Ask @Ada");
  const offered = page.getByRole("option", { name: admin.name, exact: true });
  await expect(offered).toBeInViewport({ ratio: 1 });
  await offered.click();
  await page.keyboard.type("first");
  // One draft in both.
  await expect(panel.getByRole("textbox", { name: "Reply" })).toHaveValue(
    `Ask @${admin.name} first`,
  );
  await bubbleButton(page, "Send").click();
  await expect(bubbleMessage(page, "first").locator("[data-mention]")).toHaveText(`@${admin.name}`);
  await expect(panel.locator("[data-discussion-message]")).toHaveCount(2);

  const chooseForAnswer = async (choice: "Change" | "Delete") => {
    await bubbleMessages(page)
      .nth(1)
      .getByRole("button", { name: /^Actions for the message of / })
      .click();
    await page.getByRole("menuitem", { name: choice }).click();
  };
  await chooseForAnswer("Change");
  const changeField = bubble(page).getByRole("textbox", { name: "Change the message" });
  await expect(changeField).toBeFocused();
  await changeField.fill("One is a copy.");
  await bubbleButton(page, "Save").click();
  await expect(bubbleMessage(page, "One is a copy.")).toContainText("edited");
  await expect(panel).toContainText("One is a copy.");

  await bubbleButton(page, "Resolve").click();
  await expect(bubble(page)).toContainText(`Resolved by ${member.name}`);
  await expect(panel).toContainText(`Resolved by ${member.name}`);
  // And the other way round.
  await panel.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(bubbleButton(page, "Resolve")).toBeVisible();
  expect(await storedStatus(request, threadId)).toBe("open");

  await bubbleButton(page, "Copy link").click();
  await expect
    .poll(() => readClipboardText(page))
    .toContain(`/d/${onlineShopId}?discussion=${threadId}`);

  await chooseForAnswer("Delete");
  const dialog = page.getByRole("dialog", { name: "Delete this message?" });
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(bubbleMessages(page)).toHaveCount(1);
  await expect(panel.locator("[data-discussion-message]")).toHaveCount(1);
  expect(await storedTexts(request, threadId)).toEqual([question]);
  // Somebody else's message, and a thread with one, are not theirs to delete (DS-06).
  await expect(bubble(page).getByRole("button", { name: /^Actions for / })).toHaveCount(0);
  await bubbleButton(page, "Thread actions").click();
  await expect(page.getByRole("menuitem")).toHaveText(["Connect to", "Disconnect"]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("DS-12.2 an own thread is deleted from its bubble, with its pin and its row", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, question, orders, placeOnOrders);
  await openWholeShop(page);
  await openThreadsTab(page);
  await openPin(page, pinOnOrders);
  await bubbleButton(page, "Thread actions").click();
  await page.getByRole("menuitem", { name: "Delete thread" }).click();
  await page
    .getByRole("dialog", { name: "Delete this thread?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(bubble(page)).toHaveCount(0);
  await expect(pins(page)).toHaveCount(0);
  await expect(threadsPanel(page)).toContainText("No open threads.");
});

test("DS-11.4 DS-12.2 with view a pin opens, and nothing in the bubble writes", async ({
  page,
  request,
}) => {
  await openWithThread(page, request, "view");
  await openPin(page, pinOnOrders);
  await expect(bubble(page)).toContainText(
    "You can read threads here. Ask for comment access to write.",
  );
  await expect(bubble(page).getByRole("textbox")).toHaveCount(0);
  const names = await bubble(page)
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
  expect(names).toEqual(["Copy link", "Close"]);
  // Reading counts all the same.
  await expect(pinNamed(page, pinOnOrders)).toHaveAccessibleName(/no replies$/);
});

test("DS-10.2 DS-12.2 no attack text runs or loads anything in the bubble", async ({
  page,
  server,
}) => {
  test.setTimeout(120_000);
  const { dialogs, foreignRequests } = followAttacks(page, server.origin);
  const [tableId = ""] = await storeShopWithTables(page, [imageText]);
  const threadId = await startCanvasThreadThroughApi(
    page.request,
    imageText,
    { kind: "table", id: tableId },
    { x: 20, y: 20 },
  );
  for (const text of attackTexts) {
    await answerThroughApi(page.request, threadId, text);
  }
  // The first is the starter's, whose name the pin and the bubble have.
  const names = [imageText, ...attackTexts];
  await nameAuthors(page, names);
  await page.goto(`/d/${onlineShopId}?discussion=${threadId}`);
  await expect(bubbleMessages(page)).toHaveCount(names.length);
  await expect(bubble(page)).toHaveAccessibleName(`Thread by ${imageText}`);
  await expect(bubble(page).locator("h2 [title]")).toHaveText(imageText);
  await expect(bubble(page).locator("[data-message-author]")).toHaveText(names);
  expect(await foreignPartsIn(bubble(page))).toEqual([]);
  // The pin, with its name, is on the page too. The links are those of the messages, which were looked at
  // above: an address of the web may have such a text in it.
  const traces = await readTracesOfAttacks(page);
  const messageLink = '<a target="_blank" rel="noopener noreferrer nofollow"';
  expect(traces.filter((trace) => !trace.startsWith(messageLink))).toEqual([]);

  await page.waitForLoadState("networkidle");
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test("DS-12.3 the bubble closes with Escape, its button and a click on the empty canvas, and the pin has the focus", async ({
  page,
  request,
}) => {
  await openWithThread(page, request);
  const pin = pinNamed(page, pinOnOrders);
  const empty = await emptyCanvasPoint(page);
  const ways: [name: string, close: () => Promise<void>][] = [
    ["Escape", () => page.keyboard.press("Escape")],
    ["its button", () => bubbleButton(page, "Close").click()],
    ["the empty canvas", () => page.mouse.click(empty.x, empty.y)],
  ];
  for (const [name, close] of ways) {
    await pin.click();
    await expect(bubbleMessages(page), name).toHaveCount(1);
    await close();
    await expect(bubble(page), name).toHaveCount(0);
    await expect(pin, name).toBeFocused();
  }

  // Escape leaves typed text alone, and it is there again after another way.
  await pin.click();
  await bubbleReply(page).fill("Half a thought");
  await page.keyboard.press("Escape");
  await expect(bubbleReply(page)).toHaveValue("Half a thought");
  await bubbleButton(page, "Close").click();
  await pin.click();
  await expect(bubbleReply(page)).toHaveValue("Half a thought");
});

for (const [width, height] of [
  [1600, 1000],
  [700, 900],
] as const) {
  test(`DS-12.3 the bubble stays whole and beside its pin at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await storeOnlineShop(page);
    await startCanvasThreadThroughApi(page.request, question, orders, placeOnOrders);
    await openWholeShop(page);
    // The panels would lie over a narrow canvas.
    for (const name of ["Toggle the left panel", "Toggle the right panel"]) {
      const toggle = page.getByRole("button", { name });
      if ((await toggle.getAttribute("aria-pressed")) === "true") {
        await toggle.click();
      }
    }
    await page.keyboard.press("Shift+1");
    const pin = pinNamed(page, pinOnOrders);
    await openPin(page, pinOnOrders);
    await expectBubbleBesidePin(page, pin, "when it opens");
    const canvasBox = (await canvas(page).boundingBox())!;
    await page.mouse.move(canvasBox.x + 20, canvasBox.y + canvasBox.height / 2);
    for (const [x, y] of [
      [80, 0],
      [-160, 60],
      [60, -120],
    ] as const) {
      await page.mouse.wheel(x, y);
      await page.waitForTimeout(100);
      await expectBubbleBesidePin(page, pin, `after a pan by ${x}, ${y}`);
    }
    // The keys of the app do nothing inside a dialog, and zoomTo begins with one.
    await page.getByRole("button", { name: "Zoom out" }).focus();
    for (const percent of [100, 50]) {
      await zoomTo(page, percent);
      await expect(bubble(page)).toBeVisible();
    }
  });
}

test("DS-12.3 in a window too narrow for the bubble the thread goes on in the Threads tab", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startCanvasThreadThroughApi(page.request, question, orders, placeOnOrders);
  await openWholeShop(page);
  await openPin(page, pinOnOrders);
  await bubbleReply(page).fill("Half a thought");
  await page.setViewportSize({ width: 330, height: 700 });
  await expect(bubble(page)).toHaveCount(0);
  await expect(threadsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(threadsPanel(page)).toContainText(question);
  await expect(threadsPanel(page).getByRole("textbox", { name: "Reply" })).toHaveValue(
    "Half a thought",
  );
});
