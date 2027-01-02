// The AI tab in the design preview (AI-01, AI-03, AI-07, AI-11): every state of the assistant's panel, on
// made-up chats. The static build has none of it (AI-01.4), so these run on the build for a server.
import type { Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { applyChanges, closeReview, expectReview } from "../e2e/change-review-pages";
import { readClipboardText } from "../e2e/clipboard-steps";
import { setUpThroughApi } from "./account-steps";
import {
  announcement,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  lastAnswer,
  openAssistantPreview,
} from "./assistant-steps";
import { expectNoAxeViolationsInPanel, rightPanel } from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

const pretendAnswer = "is shown on the canvas with a click.";

/** Each state and a text only it has. */
const states = [
  { name: "assistant", text: "1 layout change" },
  { name: "assistant-empty", text: "You see every change before it is applied." },
  { name: "assistant-no-tables", text: "The diagram has no tables yet." },
  { name: "assistant-findings", text: "5 findings" },
  { name: "assistant-many-findings", text: "30 findings" },
  { name: "assistant-arrange", text: "Group Sales" },
  { name: "assistant-arrange-all", text: "Every table moves to a tidy layout" },
  { name: "assistant-consent", text: "Your messages go to api.example.com" },
  { name: "assistant-provider-changed", text: "Your messages now go to api.example.com" },
  { name: "assistant-words", text: "3 messages left today" },
  { name: "assistant-writing", text: "Writing..." },
  { name: "assistant-counting", text: "24 tables so far" },
  { name: "assistant-left-out", text: "did not fit your diagram and was left out." },
  { name: "assistant-cut-off", text: "The answer was cut off." },
  { name: "assistant-continued", text: "The answer is being continued" },
  { name: "assistant-does-not-fit", text: "Change 2 cannot be made" },
  { name: "assistant-stopped", text: "You stopped this answer." },
  { name: "assistant-applied", text: "The undo history ended" },
  { name: "assistant-undone", text: "Undone:" },
  { name: "assistant-broke-off", text: "This answer is not complete." },
  { name: "assistant-limit", text: "You have no messages left today." },
  { name: "assistant-long-chat", text: "The assistant no longer sees the messages above." },
  { name: "assistant-not-kept", text: "This browser cannot store the chat" },
  { name: "assistant-read-only", text: "You can no longer change this diagram" },
  { name: "assistant-not-saved", text: "Save the diagram to use the assistant." },
  { name: "assistant-failed-key-refused", text: "refused the key of this instance." },
  { name: "assistant-failed-out-of-credit", text: "out of credit or at its limit." },
  { name: "assistant-failed-busy", text: "Try again in a few minutes." },
  { name: "assistant-failed-model-missing", text: "does not have the model that is set." },
  { name: "assistant-failed-request-refused", text: "did not take this request." },
  { name: "assistant-failed-declined", text: "declined to answer this." },
  { name: "assistant-failed-timeout", text: "took too long to answer." },
  { name: "assistant-failed-unreachable", text: "got no answer from the assistant's provider." },
];

/** Whether the panel or something in it is wider than its place; a wide code block scrolls. */
const hasSidewaysOverflow = (page: Page) =>
  assistantPanel(page).evaluate((panel) =>
    [panel, ...panel.querySelectorAll("*")].some(
      (element) =>
        element.tagName !== "PRE" &&
        !element.classList.contains("sr-only") &&
        getComputedStyle(element).display !== "inline" &&
        element.scrollWidth > element.clientWidth + 1,
    ),
  );

for (const { name, text } of states) {
  test(`AI-01.7 the preview's ${name} fits its panel, and axe finds nothing in both themes`, async ({
    page,
  }) => {
    await openAssistantPreview(page, name);
    await expect(assistantTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(assistantPanel(page)).toContainText(text);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expectNoAxeViolationsInPanel(page, `${name}, ${colorScheme}`);
    }
    for (const width of [1600, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await hasSidewaysOverflow(page), `at ${width} px`).toBe(false);
    }
  });
}

test("AI-01.7 the tab stands beside the other three on a small window", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openAssistantPreview(page);
  const tabs = rightPanel(page).getByRole("tab");
  await expect(tabs).toHaveCount(4);
  const closeButton = await rightPanel(page)
    .getByRole("button", { name: "Close the right panel" })
    .boundingBox();
  const tab = await assistantTab(page).boundingBox();
  expect(tab!.x + tab!.width).toBeLessThanOrEqual(closeButton!.x);
  await assistantTab(page).press("Home");
  await expect(tabs.first()).toBeFocused();
  await page.keyboard.press("End");
  await expect(assistantTab(page)).toBeFocused();
  await expect(chatMessages(page)).toHaveCount(2);
});

test("AI-01.6 no message can be sent before Continue, and the focus is in the field then", async ({
  page,
}) => {
  await openAssistantPreview(page, "assistant-consent");
  await expect(assistantPanel(page)).toContainText("example-model");
  await expect(assistantPanel(page)).toContainText("the messages of this chat");
  await expect(assistantPanel(page)).toContainText("the diagram's name, description and database");
  await expect(assistantPanel(page)).toContainText(
    "its tables, relationships, enums, groups and notes, with their comments",
  );
  await expect(assistantPanel(page)).toContainText("which tables you have selected");
  await expect(assistantField(page)).toHaveCount(0);
  await expect(assistantButton(page, "Send")).toHaveCount(0);
  await assistantButton(page, "Continue").press("Enter");
  await expect(assistantField(page)).toBeFocused();
  await expect(assistantField(page)).toHaveValue("");
});

test("AI-01.6 another provider is agreed to again, and what was typed is kept", async ({
  page,
}) => {
  await openAssistantPreview(page, "assistant-provider-changed");
  await expect(chatMessages(page)).toHaveCount(2);
  await expect(assistantField(page)).toHaveCount(0);
  await assistantButton(page, "Continue").click();
  await expect(assistantField(page)).toHaveValue("Can a wishlist have a name?");
});

test("AI-01.7 Enter sends, Shift+Enter makes a line, and the answer shows while it is written", async ({
  page,
}) => {
  await openAssistantPreview(page, "assistant-empty");
  await expect(assistantButton(page, "Send")).toBeDisabled();
  await assistantField(page).focus();
  await page.keyboard.press("Enter");
  await expect(chatMessages(page)).toHaveCount(0);
  await page.keyboard.type("First line");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("second line");
  await expect(assistantField(page)).toHaveValue("First line\nsecond line");
  await expect(chatMessages(page)).toHaveCount(0);

  await page.keyboard.press("Enter");
  await expect(chatMessages(page).first()).toContainText("second line");
  await expect(assistantField(page)).toHaveValue("");
  await expect(assistantField(page)).toBeFocused();
  await expect(announcement(page)).toHaveText("The assistant is answering.");
  await expect(lastAnswer(page)).toContainText("This is the design preview,");
  await expect(assistantButton(page, "Stop")).toBeVisible();

  await expect(lastAnswer(page)).toContainText(pretendAnswer);
  await expect(announcement(page)).toHaveText("The answer is finished.");
  await expect(assistantButton(page, "Send")).toBeVisible();
});

test("AI-07.5 Esc and Stop end an answer, and the text so far stays", async ({ page }) => {
  for (const viewName of ["assistant-writing", "assistant-counting"]) {
    await openAssistantPreview(page, viewName);
    const text = await lastAnswer(page).locator("[data-chat-text]").textContent();
    if (viewName === "assistant-writing") {
      await assistantPanel(page).getByRole("group", { name: "Chat with the assistant" }).focus();
      await page.keyboard.press("Escape");
    } else {
      await assistantButton(page, "Stop").click();
    }
    await expect(lastAnswer(page)).toContainText("You stopped this answer.");
    await expect(lastAnswer(page).locator("[data-chat-text]")).toHaveText(text!);
    await expect(announcement(page)).toHaveText("The answer was stopped.");
    await expect(assistantField(page)).toBeFocused();
  }
});

test("AI-11.4 a message that failed is back in the field, and Try again sends it", async ({
  page,
}) => {
  await openAssistantPreview(page, "assistant-broke-off");
  // The part that was complete is still offered.
  await expect(assistantButton(page, "View changes")).toBeVisible();
  await expect(assistantField(page)).toHaveValue(/wishlists/);
  await assistantButton(page, "Try again").click();
  await expect(assistantField(page)).toHaveValue("");
  await expect(assistantPanel(page).locator("[data-assistant-problem]")).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText(pretendAnswer);
});

test("AI-11.6 with no message left the text can be typed and not sent", async ({ page }) => {
  await openAssistantPreview(page, "assistant-limit");
  await assistantField(page).fill("One more");
  await expect(assistantButton(page, "Send")).toBeDisabled();
  await assistantField(page).press("Enter");
  await expect(chatMessages(page)).toHaveCount(2);
  await expect(assistantField(page)).toHaveValue("One more");
});

test("AI-01.7 the field counts from 9,000 characters on and sends no more than 10,000", async ({
  page,
}) => {
  await openAssistantPreview(page, "assistant-empty");
  await assistantField(page).fill("a".repeat(10_000));
  await expect(assistantPanel(page)).toContainText("10,000 of 10,000 characters");
  await expect(assistantButton(page, "Send")).toBeEnabled();
  await assistantField(page).fill("a".repeat(10_001));
  await expect(assistantButton(page, "Send")).toBeDisabled();
});

test("AI-07.1 AI-07.4 the line of counts leads to the review, and Undo all takes the changes back", async ({
  page,
}) => {
  await openAssistantPreview(page);
  const counts = lastAnswer(page).locator("[data-suggestion-counts]");
  await expect(counts).toHaveText(/^1 table added, .*, 2 tables removed, .*, 1 layout change$/);
  await assistantButton(page, "View changes").click();
  await expectReview(page, "Add wishlists");
  await closeReview(page).click();
  await expect(assistantButton(page, "View changes")).toBeVisible();

  await assistantButton(page, "View changes").click();
  await expectReview(page, "Add wishlists");
  await applyChanges(page).click();
  await expect(lastAnswer(page)).toContainText("Applied:");
  await assistantButton(page, "Undo all").click();
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect(assistantButton(page, "View changes")).toBeFocused();

  // The keys do the same.
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(assistantButton(page, "Ask again")).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(lastAnswer(page)).toContainText("Undone:");
});

test("AI-07.6 Ask again replaces the answer", async ({ page }) => {
  await openAssistantPreview(page);
  await assistantButton(page, "Ask again").click();
  await expect(lastAnswer(page)).toContainText(pretendAnswer);
  await expect(chatMessages(page)).toHaveCount(2);
});

test("AI-06.6 a table's name in backticks locates the table, and other code is plain", async ({
  page,
}) => {
  await openAssistantPreview(page);
  await expect(assistantButton(page, "users")).toBeVisible();
  // The diagram has no such table until the changes are applied.
  await expect(assistantButton(page, "wishlists")).toHaveCount(0);
  await expect(lastAnswer(page).locator("code", { hasText: "wishlists" })).toHaveCount(1);
  await assistantButton(page, "products").press("Enter");
  await expect(page.locator('[data-table-node="products"]')).toBeInViewport();
});

test("AI-01.8 Copy copies a code block exactly", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAssistantPreview(page, "assistant-words");
  await assistantButton(page, "Copy").click();
  await expect(page.getByText("Code copied", { exact: true })).toBeVisible();
  expect(await readClipboardText(page)).toBe(
    "SELECT orders.id, orders.status, orders.placed_at FROM orders WHERE orders.user_id = $1 ORDER BY orders.placed_at DESC;",
  );
});

test("AI-01.8 no attack text of either side leaves a link, an image, an element, a dialog or a request", async ({
  page,
  server,
}) => {
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  const foreignRequests: string[] = [];
  page.on("request", (request) => {
    const { origin, protocol } = new URL(request.url());
    if (protocol.startsWith("http") && origin !== server.origin) {
      foreignRequests.push(request.url());
    }
  });
  await openAssistantPreview(page, "assistant-attacks");
  await expect(chatMessages(page)).toHaveCount(attackTexts.length * 2);
  const foreignParts = await assistantPanel(page).evaluate((panel) => {
    const known = "BLOCKQUOTE BR BUTTON CODE DIV EM LI OL P PRE STRONG UL".split(" ");
    return [...panel.querySelectorAll("[data-chat-message] *")]
      .filter((element) => element.closest("svg.lucide-icon") === null)
      .filter(
        (element) =>
          !known.includes(element.tagName) ||
          [...element.attributes].some(({ name }) => /^on|^src|^href$|action$/i.test(name)),
      )
      .map((element) => element.outerHTML);
  });
  expect(foreignParts).toEqual([]);
  await expect(assistantPanel(page).getByRole("link")).toHaveCount(0);
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});
