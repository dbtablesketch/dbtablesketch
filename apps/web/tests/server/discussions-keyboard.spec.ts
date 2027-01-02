// The Discussions tab without a mouse (DS-02.7) against the real binary: every step from the canvas to
// a sent, changed and deleted message, where the focus is after each, and what a screen reader hears.
import type { Locator, Page } from "@playwright/test";

import { AxeBuilder } from "../e2e/axe-builder";
import { clickHeader } from "../e2e/canvas-behavior-pages";
import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import { openOnlineShop, openOnlineShopFromServer } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  discussedObject,
  discussionRow,
  discussionsPanel,
  discussionsTab,
  listTab,
  messageShown,
  messagesShown,
  newDiscussionField,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
  storedStatus,
  storedTexts,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const sendKey = "ControlOrMeta+Enter";
const rowButton = (page: Page, text: string) => discussionRow(page, text).getByRole("button");
const messageMenu = (page: Page, text: string) =>
  messageShown(page, text).getByRole("button", { name: /^Actions for the message of / });
const rightPanelRegion = (page: Page) => page.locator('[data-editor-region="right-panel"]');

const hasFocus = (target: Locator) =>
  target.evaluate((element) => element === document.activeElement);

/** Presses the key until the target has the focus, as somebody without a mouse gets there. */
async function pressUntilFocused(page: Page, key: string, target: Locator): Promise<void> {
  await expect(target).toBeVisible();
  for (let pressCount = 0; pressCount < 30 && !(await hasFocus(target)); pressCount += 1) {
    await page.keyboard.press(key);
  }
  await expect(target).toBeFocused();
}

const tabTo = (page: Page, target: Locator) => pressUntilFocused(page, "Tab", target);

/** Opens the menu that has the focus with Enter and chooses in it by the arrow keys. */
async function chooseByKeyboard(page: Page, choice: string): Promise<void> {
  await page.keyboard.press("Enter");
  await pressUntilFocused(page, "ArrowDown", page.getByRole("menuitem", { name: choice }));
  await page.keyboard.press("Enter");
}

test("DS-02.7 F6 reaches the panel, and the keyboard goes through its tabs, the list and a discussion", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await startDiscussionThroughApi(page.request, "Who owns this?");
  await page.keyboard.press("ControlOrMeta+;");
  await expect(discussionRow(page, "Who owns this?")).toBeVisible();

  await pressUntilFocused(page, "F6", rightPanelRegion(page));
  await page.keyboard.press("Tab");
  await expect(discussionsTab(page)).toBeFocused();
  await tabTo(page, listTab(page, "Open"));
  await page.keyboard.press("ArrowRight");
  await expect(listTab(page, "Resolved")).toBeFocused();
  await expect(discussionsPanel(page)).toContainText("No resolved discussions.");
  await page.keyboard.press("ArrowLeft");
  await expect(listTab(page, "Open")).toBeFocused();
  await tabTo(page, rowButton(page, "Why two totals?"));
  await page.keyboard.press("Enter");
  await expect(panelButton(page, "Back")).toBeFocused();

  await tabTo(page, answerField(page));
  await page.keyboard.type("One is a copy.");
  await page.keyboard.press(sendKey);
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  await expect(answerField(page)).toBeFocused();
  await expect(answerField(page)).toHaveValue("");

  // By the button the focus comes back to the field too.
  await page.keyboard.type("Then drop it.");
  await tabTo(page, panelButton(page, "Send"));
  await page.keyboard.press("Enter");
  await expect(messageShown(page, "Then drop it.")).toBeVisible();
  await expect(answerField(page)).toBeFocused();
  expect(await storedTexts(page.request, threadId)).toEqual([
    "Why two totals?",
    "One is a copy.",
    "Then drop it.",
  ]);

  await page.keyboard.type("Not yet");
  await page.keyboard.press("Escape");
  await expect(answerField(page)).toBeFocused();
  await expect(answerField(page)).toHaveValue("Not yet");
  await page.keyboard.press("F6");
  await expect(answerField(page)).not.toBeFocused();
  await pressUntilFocused(page, "Shift+F6", rightPanelRegion(page));
  await tabTo(page, answerField(page));
  await expect(answerField(page)).toHaveValue("Not yet");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await expect(rowButton(page, "Why two totals?")).toBeFocused();
});

test("DS-02.7 Resolve and Undo keep the focus, and menus and questions give it back", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const threadId = await startDiscussionThroughApi(page.request, "Why two totals?");
  await answerThroughApi(page.request, threadId, "One is a coppy.");
  await openDiscussionsTab(page);
  await tabTo(page, rowButton(page, "Why two totals?"));
  await page.keyboard.press("Enter");

  await tabTo(page, panelButton(page, "Resolve"));
  await page.keyboard.press("Enter");
  await expect(panelButton(page, "Undo")).toBeFocused();
  expect(await storedStatus(page.request, threadId)).toBe("resolved");
  await page.keyboard.press("Enter");
  await expect(panelButton(page, "Resolve")).toBeFocused();
  expect(await storedStatus(page.request, threadId)).toBe("open");

  const changeField = discussionsPanel(page).getByRole("textbox", { name: "Change the message" });
  await tabTo(page, messageMenu(page, "One is a coppy."));
  await chooseByKeyboard(page, "Change");
  await expect(changeField).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(changeField).toHaveValue("One is a coppy.");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("One is a copy.");
  await page.keyboard.press(sendKey);
  await expect(messageMenu(page, "One is a copy.")).toBeFocused();
  expect(await storedTexts(page.request, threadId)).toEqual(["Why two totals?", "One is a copy."]);

  const question = page.getByRole("dialog", { name: "Delete this message?" });
  await chooseByKeyboard(page, "Delete");
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  await expect(messageMenu(page, "One is a copy.")).toBeFocused();
  await chooseByKeyboard(page, "Delete");
  await tabTo(page, question.getByRole("button", { name: "Delete" }));
  await page.keyboard.press("Enter");
  await expect(question).toHaveCount(0);
  await expect(messagesShown(page)).toHaveCount(1);
  await expect(panelButton(page, "Back")).toBeFocused();

  await tabTo(page, panelButton(page, "Discussion actions"));
  await chooseByKeyboard(page, "Delete discussion");
  const threadQuestion = page.getByRole("dialog", { name: "Delete this discussion?" });
  await expect(threadQuestion).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panelButton(page, "Discussion actions")).toBeFocused();
});

test("DS-02.7 Esc in the empty field of a new discussion goes back and leaves the selection", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Shift+1");
  await clickHeader(page, "orders");
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await expect(newDiscussionField(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(newDiscussionField(page)).toHaveCount(0);
  await expect(listTab(page, "Open")).toBeFocused();

  await page.keyboard.press("ControlOrMeta+Shift+;");
  await expect(discussedObject(page)).toContainText("orders");
  await page.keyboard.type("Why two totals?");
  await page.keyboard.press("Escape");
  await expect(newDiscussionField(page)).toBeFocused();
  await expect(newDiscussionField(page)).toHaveValue("Why two totals?");

  // Try again goes away with the problem, and the field has the focus.
  let isFirstTry = true;
  await page.route("**/discussions", async (route) => {
    if (isFirstTry && route.request().method() === "POST") {
      isFirstTry = false;
      await route.abort();
    } else {
      await route.fallback();
    }
  });
  await page.keyboard.press(sendKey);
  await tabTo(page, panelButton(page, "Try again"));
  await page.keyboard.press("Enter");
  await expect(messageShown(page, "Why two totals?")).toBeVisible();
  await expect(panelButton(page, "Back")).toBeFocused();
});

test("DS-02.7 a message that comes into the open discussion is announced once", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(request, "Why two totals?");
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await tabTo(page, rowButton(page, "Why two totals?"));
  await page.keyboard.press("Enter");
  await expect(messagesShown(page)).toHaveCount(1);

  await discussionsPanel(page)
    .locator("[data-thread-announcement]")
    .evaluate((region) => {
      const report = window as unknown as { announced: string[] };
      report.announced = [];
      new MutationObserver(() => report.announced.push(region.textContent.trim())).observe(region, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
  const announced = () =>
    page.evaluate(() => (window as unknown as { announced: string[] }).announced);
  /** The page reads again when it becomes visible (D4 of the discussions-panel plan). */
  const readAgain = async () => {
    const answer = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith(`/discussions/${threadId}`),
    );
    await setPageVisibility(page, "visible");
    await answer;
  };

  await readAgain();
  await answerThroughApi(request, threadId, "One is a **copy**.");
  await readAgain();
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  await expect.poll(announced).toEqual([`${admin.name}: One is a copy.`]);
  await readAgain();
  expect(await announced()).toEqual([`${admin.name}: One is a copy.`]);

  // The same words twice are two announcements.
  await tabTo(page, answerField(page));
  for (const text of ["Then drop it.", "Today."]) {
    await page.keyboard.type(text);
    await page.keyboard.press(sendKey);
    await expect(messageShown(page, text)).toBeVisible();
    await expect(answerField(page)).toHaveValue("");
  }
  await expect
    .poll(announced)
    .toEqual([`${admin.name}: One is a copy.`, "Message sent", "Message sent"]);
});

test("DS-02.7 Mark all as read keeps the focus", async ({ page, request }) => {
  await shareShopWithMember(page, request, "comment");
  await openOnlineShop(page);
  // What was there before the first look is not unread.
  await openDiscussionsTab(page);
  await startDiscussionThroughApi(request, "Why two totals?");
  await setPageVisibility(page, "visible");
  await expect(discussionsPanel(page).getByText("Unread")).toHaveCount(1);
  await tabTo(page, panelButton(page, "Mark all as read"));
  await page.keyboard.press("Enter");
  await expect(discussionsPanel(page).getByText("Unread")).toHaveCount(0);
  await expect(panelButton(page, "Mark all as read")).toBeFocused();
  await expect(panelButton(page, "Mark all as read")).toBeDisabled();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-02.7 axe finds nothing in the question before unsent text is left in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await openOnlineShopFromServer(page);
    await page.keyboard.press("ControlOrMeta+Shift+;");
    await newDiscussionField(page).fill("Why two totals?");
    await page.getByRole("link", { name: "Back to your diagrams" }).click();
    const question = page.getByRole("dialog", { name: "Leave without sending?" });
    await expect(question).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  });
}
