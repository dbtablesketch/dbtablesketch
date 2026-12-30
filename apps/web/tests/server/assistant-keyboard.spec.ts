// The assistant without a mouse (AI-01.7), against the real binary and a provider inside the test: a
// question, Stop, View changes, Apply, Undo all, Ask again and a new chat, with where the focus is after
// each, what a screen reader hears, and axe on every state in both themes.
import type { Locator, Page } from "@playwright/test";

import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import {
  announcement,
  assistantButton,
  assistantField,
  assistantPanel,
  chatMessages,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import { openOnlineShop, storedDocument, storeOnlineShop } from "./diagram-steps";
import { expectNoAxeViolationsInPanel } from "./discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
  type ProviderRefusal,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

type Turn = ModelTurn | ProviderRefusal;

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: (Turn | Promise<Turn>)[] = [];
let provider: FakeAssistantProvider;

/** What the provider never comes to, so an answer runs until the person ends it. */
const never = new Promise<never>(() => {});

test.beforeEach(async ({ page }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await storeOnlineShop(page);
  await setAssistant(page.request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
});
test.afterEach(() => provider.close());

const suggestionLine = (page: Page): Locator => lastAnswer(page).locator("[data-suggestion]");

async function expectAccessible(page: Page, state: string): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expectNoAxeViolationsInPanel(page, `${state}, ${colorScheme}`);
  }
}

/** Types into the field, which has the focus, and sends with Enter. */
async function typeAndSend(page: Page, message: string): Promise<void> {
  await expect(assistantField(page)).toBeFocused();
  await page.keyboard.type(message);
  await page.keyboard.press("Enter");
}

/** Moves on with Tab until this has the focus. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let count = 0; count < 30; count += 1) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
  }
  await expect(target).toBeFocused();
}

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

test("AI-01.7 AI-07.5 Stop and Escape work by keyboard, and the focus is in the field after each", async ({
  page,
}) => {
  test.setTimeout(120_000);
  turns = [{ text: "The shop has ", heldBack: { text: "eight tables.", whenReleased: never } }];
  await typeAndSend(page, "How many tables are there?");
  await expect(lastAnswer(page)).toContainText("The shop has");
  await expect(assistantField(page)).toBeFocused();
  await expectAccessible(page, "an answer that is written");
  await page.keyboard.press("Tab");
  await expect(assistantButton(page, "Stop")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(lastAnswer(page)).toContainText("You stopped this answer.");
  await expect(announcement(page)).toHaveText("The answer was stopped.");
  await expect(assistantField(page)).toBeFocused();
  await expectAccessible(page, "a stopped answer");

  // An Ask again of which nothing came: the answer from before is back, and nothing failed.
  turns = [never];
  await page.keyboard.press("Shift+Tab");
  await expect(assistantButton(page, "Ask again")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(announcement(page)).toHaveText("The assistant is answering.");
  await expect(assistantField(page)).toBeFocused();
  await expect.poll(() => provider.requests.length).toBe(2);
  await page.keyboard.press("Escape");
  await expect(lastAnswer(page)).toContainText("The shop has");
  await expect(announcement(page)).toHaveText("The answer was stopped.");
  await expect(assistantField(page)).toBeFocused();

  turns = [{ status: 401, code: "invalid_api_key" }];
  await typeAndSend(page, "And columns?");
  await expect(assistantPanel(page).getByRole("alert")).toContainText("refused the key");
  await expect(assistantField(page)).toHaveValue("And columns?");
  await expect(assistantField(page)).toBeFocused();
  await expectAccessible(page, "a question that failed");

  await tabTo(page, assistantButton(page, "New chat"));
  await page.keyboard.press("Enter");
  await expect(chatMessages(page)).toHaveCount(0);
  await expect(announcement(page)).toHaveText("A new chat began.");
  await expect(assistantField(page)).toBeFocused();
  await expectAccessible(page, "an empty chat");
});

test("AI-01.7 AI-07.4 View changes, Apply and Undo all work by keyboard, and the focus is never lost", async ({
  page,
}) => {
  test.setTimeout(120_000);
  turns = [suggest(wishlistOperations), { text: "Done." }];
  await typeAndSend(page, "People ask for wishlists.");
  await expect(viewChanges(page)).toBeVisible();
  await expect(assistantField(page)).toBeFocused();
  await expectAccessible(page, "a suggestion");

  await page.keyboard.press("Shift+Tab");
  await expect(assistantButton(page, "Ask again")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(viewChanges(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expectReview(page, suggestionReviewTitle);
  await page.keyboard.press("Escape");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(viewChanges(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expectReview(page, suggestionReviewTitle);
  await tabTo(page, applyChanges(page));
  await page.keyboard.press("Enter");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(suggestionLine(page)).toContainText("Applied:");
  // The line and not Undo all, so a key that is held down undoes nothing.
  await expect(suggestionLine(page)).toBeFocused();
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  await expectAccessible(page, "an applied suggestion");

  await page.keyboard.press("Tab");
  await expect(assistantButton(page, "Undo all")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(suggestionLine(page)).toContainText("Undone:");
  await expect(viewChanges(page)).toBeFocused();
  await expect.poll(() => storedTableNames(page)).not.toContain("wishlists");
  await expectAccessible(page, "an undone suggestion");
});
