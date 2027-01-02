// The Discussions tab in the design preview (DS-02, DS-04, DS-06, DS-10): every state of the panel, on
// a pretend server in the page. The static build has none of it (DS-07.6).
import type { Page } from "@playwright/test";

import { readClipboardText } from "../e2e/clipboard-steps";
import { setUpThroughApi } from "./account-steps";
import { openDesignPreview } from "./design-preview-steps";
import {
  answerField,
  chooseInMessageMenu,
  choicesForDiscussion,
  discussionRow,
  discussionRows,
  discussionsPanel,
  discussionsTab,
  expectNoAxeViolationsInPanel,
  goBackToList,
  messageShown,
  messagesShown,
  openDiscussion,
  panelButton,
  rightPanel,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

const viewOnlySentence = "You can read discussions here. Ask for comment access to write.";

async function openPreview(page: Page, show = "discussions"): Promise<void> {
  await openDesignPreview(page, `?show=${show}`);
  await discussionsTab(page).click();
  await expect(discussionRows(page).first()).toBeVisible();
}

test("DS-02.3 the preview lists open discussions by their newest message, and Back returns to the same row", async ({
  page,
}) => {
  await openPreview(page);
  await expect(discussionRows(page)).toHaveCount(5);
  const newest = discussionRows(page).first();
  await expect(newest).toContainText("orders");
  // The beginning is plain text, without the marks.
  await expect(newest).toContainText("The order total is stored twice");
  await expect(newest).toContainText("2 replies");
  await expect(newest).toContainText("Cleo Example");
  await expect(newest).toContainText("5 minutes ago");
  await expect(newest.getByText("Unread")).toBeAttached();
  await expect(discussionRow(page, "Deleted table coupons")).toHaveCount(1);
  await expect(discussionRow(page, "Whole diagram")).toHaveCount(1);
  await expect(discussionRow(page, "Message deleted")).toHaveCount(1);

  await openDiscussion(page, "The order total");
  await expect(panelButton(page, "Back")).toBeFocused();
  await goBackToList(page);
  await expect(newest.getByRole("button")).toBeFocused();
});

test("AC-07.6 in the preview each message has its author's photo, or their initials", async ({
  page,
}) => {
  await openPreview(page);
  await openDiscussion(page, "The order total");
  const messageOf = (name: string) =>
    messagesShown(page).filter({ has: page.locator("[data-message-author]", { hasText: name }) });
  await expect(messageOf("Cleo Example").first().locator("img")).toBeVisible();
  await expect(messageOf("Ana Example").first().locator("img")).toHaveCount(0);
  await expect(messageOf("Ana Example").first()).toContainText("AE");
});

test("DS-03.5 DS-03.6 in the preview a discussion is read once it was opened, or with Mark all as read", async ({
  page,
}) => {
  await openPreview(page);
  await expect(discussionsPanel(page).getByText("Unread")).toHaveCount(1);
  await openDiscussion(page, "The order total");
  // It is seen a frame after it is drawn.
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(null))),
      ),
  );
  await goBackToList(page);
  await expect(discussionsPanel(page).getByText("Unread")).toHaveCount(0);
  await expect(panelButton(page, "Mark all as read")).toBeDisabled();

  // Loaded again the preview has its discussions anew.
  await openPreview(page);
  await panelButton(page, "Mark all as read").click();
  await expect(discussionsPanel(page).getByText("Unread")).toHaveCount(0);
  await expect(panelButton(page, "Mark all as read")).toBeDisabled();
});

test("NV-04.1 the arrow keys, Home and End go through all three tabs of the right panel", async ({
  page,
}) => {
  await openPreview(page);
  const tabOf = (name: string) => rightPanel(page).getByRole("tab", { name });
  await discussionsTab(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabOf("Issues")).toBeFocused();
  await expect(tabOf("Issues")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(discussionsTab(page)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(tabOf("Issues")).toBeFocused();
  await page.keyboard.press("End");
  await expect(discussionsTab(page)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tabOf("History")).toHaveAttribute("aria-selected", "true");
});

test("DS-02.5 Copy link in the preview copies the diagram's address with the discussion", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openPreview(page);
  await openDiscussion(page, "The order total");
  await panelButton(page, "Copy link").click();
  await expect(page.getByText("Link copied", { exact: true })).toBeVisible();
  const copiedText = await readClipboardText(page);
  expect(copiedText).toMatch(/\/d\/online-shop\?discussion=[0-9a-f-]{36}$/);
});

test("DS-10.1 a message of the preview shows every format, inside the panel's width", async ({
  page,
}) => {
  await openPreview(page);
  await openDiscussion(page, "The order total");
  const message = messagesShown(page).first();
  await expect(message.locator("strong")).toHaveText("order total");
  await expect(message.locator("em")).toHaveText("twice");
  await expect(message.locator("p code")).toHaveText("orders.total");
  await expect(message.locator("pre")).toContainText("SELECT orders.id");
  await expect(message.locator("blockquote")).toContainText("agreed to pay");
  await expect(message.locator("ul > li")).toHaveCount(2);
  await expect(message.locator("ol > li")).toHaveCount(2);
  const link = message.getByRole("link", { name: "the finance team" });
  await expect(link).toHaveAttribute("href", "https://shop.example/finance");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
  await expect(messageShown(page, "I will count them today.")).toContainText("edited");

  // The wide code block scrolls inside the message, and nothing makes the panel wider.
  for (const width of [1600, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const hasOverflow = await discussionsPanel(page).evaluate((panel) =>
      [...panel.querySelectorAll("*")].some(
        (element) =>
          element.tagName !== "PRE" &&
          getComputedStyle(element).overflowX !== "visible" &&
          getComputedStyle(element).overflowX !== "hidden" &&
          element.scrollWidth > element.clientWidth,
      ),
    );
    expect(hasOverflow, `at ${width} px`).toBe(false);
  }
});

test("DS-02.6 a long discussion opens at its end and gets its older messages by a button", async ({
  page,
}) => {
  await openPreview(page);
  await openDiscussion(page, "Notes from moving the catalog");
  await expect(messagesShown(page)).toHaveCount(100);
  await expect(messageShown(page, "Step 129 is done.")).toBeInViewport();
  await panelButton(page, "Show older messages").click();
  await expect(messagesShown(page)).toHaveCount(130);
  await expect(panelButton(page, "Show older messages")).toHaveCount(0);
  await expect(messagesShown(page).first()).toContainText("Notes from moving the catalog");
});

test("DS-04.1 DS-04.2 a discussion is resolved, says by whom, and an answer opens it again", async ({
  page,
}) => {
  await openPreview(page);
  await discussionsPanel(page).getByRole("tab", { name: "Resolved" }).click();
  await expect(discussionRows(page)).toHaveCount(1);
  await openDiscussion(page, "Is this note still true?");
  await expect(discussionsPanel(page)).toContainText("Resolved by Cleo Example");
  await expect(answerField(page)).toHaveAccessibleDescription(
    "Your reply opens this discussion again.",
  );
  await answerField(page).fill("It is not.");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(messageShown(page, "It is not.")).toBeVisible();
  await expect(answerField(page)).toHaveValue("");
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(discussionsPanel(page)).not.toContainText("Resolved by");

  await panelButton(page, "Resolve").click();
  await expect(discussionsPanel(page)).toContainText("Resolved by Ada Admin");
  await panelButton(page, "Undo").click();
  await expect(panelButton(page, "Resolve")).toBeVisible();
});

test("DS-02.1 a new discussion is about the selected table, and is stored only with Send", async ({
  page,
}) => {
  await openPreview(page);
  await panelButton(page, "New discussion").click();
  const field = discussionsPanel(page).getByRole("textbox", { name: "Message" });
  await expect(field).toBeFocused();
  await expect(discussionsPanel(page)).toContainText("Whole diagram");
  await expect(panelButton(page, "Send")).toBeDisabled();
  await goBackToList(page);
  await expect(discussionRows(page)).toHaveCount(5);

  await openDiscussion(page, "The order total");
  await panelButton(page, "Show on canvas").click();
  await goBackToList(page);
  await panelButton(page, "New discussion").click();
  await expect(discussionsPanel(page).locator("[data-discussed-object]")).toContainText("orders");
  await field.fill("Which currency is this in?");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "Which currency is this in?")).toBeVisible();
  await goBackToList(page);
  await expect(discussionRows(page)).toHaveCount(6);
  await expect(discussionRows(page).first()).toContainText("Which currency is this in?");
});

test("DS-06.5 a message is changed in place, and deleting asks first", async ({ page }) => {
  await openPreview(page);
  await openDiscussion(page, "The order total");
  await chooseInMessageMenu(page, "I will count them", "Change");
  const field = discussionsPanel(page).getByRole("textbox", { name: "Change the message" });
  await expect(field).toBeFocused();
  // Exactly what was typed.
  await expect(field).toHaveValue("I will count them **today**.");
  await field.fill("I counted them.");
  await panelButton(page, "Save").click();
  await expect(messageShown(page, "I counted them.")).toContainText("edited");

  await chooseInMessageMenu(page, "I counted them.", "Delete");
  const dialog = page.getByRole("dialog", { name: "Delete this message?" });
  await expect(dialog).toContainText("This cannot be undone.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(messageShown(page, "I counted them.")).toBeVisible();
  await chooseInMessageMenu(page, "I counted them.", "Delete");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(messageShown(page, "I counted them.")).toHaveCount(0);

  // The first message keeps its place.
  await chooseInMessageMenu(page, "agreed to pay", "Delete");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(messagesShown(page).first()).toContainText("Message deleted");

  await panelButton(page, "Discussion actions").click();
  await page.getByRole("menuitem", { name: "Delete discussion" }).click();
  await page
    .getByRole("dialog", { name: "Delete this discussion?" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(discussionRows(page)).toHaveCount(4);
});

test("DS-06.6 the preview offers what the level allows", async ({ page }) => {
  await openPreview(page, "view-only");
  await expect(discussionsPanel(page)).toContainText(viewOnlySentence);
  await expect(panelButton(page, "New discussion")).toHaveCount(0);
  await openDiscussion(page, "The order total");
  await expect(discussionsPanel(page)).toContainText(viewOnlySentence);
  await expect(discussionsPanel(page).getByRole("textbox")).toHaveCount(0);
  await expect(panelButton(page, "Resolve")).toHaveCount(0);
  await expect(panelButton(page, "Discussion actions")).toHaveCount(0);
  const messageMenus = discussionsPanel(page).getByRole("button", { name: /^Actions for/ });
  await expect(messageMenus).toHaveCount(0);

  await openPreview(page, "can-comment");
  await expect(panelButton(page, "New discussion")).toBeVisible();
  await openDiscussion(page, "The order total");
  await expect(answerField(page)).toBeVisible();
  await expect(panelButton(page, "Resolve")).toBeVisible();
  // Only the person's own message has a menu, and the discussion is somebody else's.
  await expect(messageMenus).toHaveCount(1);
  expect(await choicesForDiscussion(page)).toEqual(["Attach to another object", "Detach"]);
});

test("DS-10.4 the field counts from 9,000 characters on and sends no more than 10,000", async ({
  page,
}) => {
  await openPreview(page);
  await openDiscussion(page, "Every table needs a comment");
  await answerField(page).fill("a".repeat(8_999));
  await expect(discussionsPanel(page)).not.toContainText("of 10,000 characters");
  await answerField(page).fill("a".repeat(9_000));
  await expect(discussionsPanel(page)).toContainText("9,000 of 10,000 characters");
  await answerField(page).fill("a".repeat(10_001));
  await expect(discussionsPanel(page)).toContainText("10,001 of 10,000 characters");
  await expect(panelButton(page, "Send")).toBeDisabled();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-02.7 axe finds nothing in the list, a discussion and the field in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openPreview(page);
    await expectNoAxeViolationsInPanel(page, "the list");
    await openDiscussion(page, "The order total");
    await answerField(page).fill("a".repeat(10_001));
    await expectNoAxeViolationsInPanel(page, "a discussion with a text that is too long");
    await goBackToList(page);
    await panelButton(page, "New discussion").click();
    await expectNoAxeViolationsInPanel(page, "the field for a new discussion");

    await openPreview(page, "view-only");
    await openDiscussion(page, "Notes from moving the catalog");
    await expectNoAxeViolationsInPanel(page, "a discussion that can only be read");
  });
}
