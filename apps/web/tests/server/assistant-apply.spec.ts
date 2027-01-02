// Applying what the assistant suggests, taking it back and asking again (AI-07.4, AI-07.6), against the
// real binary and a provider inside the test. The page is a member of the shop's team with edit;
// `request` is the admin, who has the diagram open too where a test is about two people.
import type { Locator, Page } from "@playwright/test";

import { card, header } from "../e2e/canvas-behavior-pages";
import {
  applyChanges,
  browserThatHandsOver,
  changeReview,
  expectReview,
  handOverChanges,
} from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  chatMessages,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { openShopForAdmin, refuseLiveConnections } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ ...browserThatHandsOver, viewport: { width: 1600, height: 1000 } });

const stepName = "Apply the assistant's changes";

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

test.beforeEach(async ({ page, request }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Nothing more." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
});
test.afterEach(() => provider.close());

const undoAll = (page: Page): Locator => assistantButton(page, "Undo all");
const askAgain = (page: Page): Locator => assistantButton(page, "Ask again");

async function storedTableNames(page: Page): Promise<string[]> {
  return (await storedDocument(page)).document.schema.tables.map(({ name }) => name);
}

/** Two clicks with nothing between them, as from a quick hand. */
const clickTwice = (button: Locator): Promise<void> =>
  button.evaluate((element) => {
    (element as HTMLElement).click();
    (element as HTMLElement).click();
  });

/** The review moves the canvas to its changes, and only tables near the view are drawn. */
const showWholeDiagram = (page: Page): Promise<void> =>
  page.getByRole("button", { name: "Fit to view" }).click();

/** Selects the table, with the whole diagram in view, and deletes it. */
async function deleteTable(page: Page, tableId: string): Promise<void> {
  // Near the corner, since a header is only some pixels high at this zoom.
  await header(page, tableId).click({ position: { x: 20, y: 6 }, timeout: 10_000 });
  await page.keyboard.press("Delete");
  await expect(card(page, tableId)).toHaveCount(0);
}

/** Opens the shop, asks, and applies what is suggested. */
async function applyWishlists(page: Page): Promise<void> {
  await openOnlineShop(page);
  await openAgreedAssistant(page);
  turns = [suggest(wishlistOperations), { text: "Done." }];
  await askAssistant(page, "People ask for wishlists.");
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await clickTwice(applyChanges(page));
  await expect(changeReview(page)).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect.poll(() => storedTableNames(page)).toContain("wishlists");
  await showWholeDiagram(page);
  await expect(card(page, "users")).toHaveCount(1);
}

test("AI-07.4 the other person sees what was applied, and Undo all, Undo and Redo say the same", async ({
  page,
  browser,
  server,
}) => {
  const adminPage = await openShopForAdmin(browser, server.origin);
  await applyWishlists(page);
  await expect(card(adminPage, "coupons")).toHaveCount(0);

  // A click by a script does not move the focus, as one of a person does.
  await undoAll(page).focus();
  await clickTwice(undoAll(page));
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect(page.getByText(`Undone: ${stepName}`).first()).toBeAttached();
  await expect(viewChanges(page)).toBeFocused();
  await expect(card(adminPage, "coupons")).toHaveCount(1);
  await expect.poll(() => storedTableNames(page)).not.toContain("wishlists");

  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(card(adminPage, "coupons")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect(card(adminPage, "coupons")).toHaveCount(1);
  await adminPage.context().close();
});

test("AI-07.4 it waits while there are later changes of one's own, and not for those of others", async ({
  page,
  browser,
  server,
}) => {
  const adminPage = await openShopForAdmin(browser, server.origin);
  await applyWishlists(page);
  await expect(card(page, "categories")).toHaveCount(1);
  await showWholeDiagram(adminPage);
  await deleteTable(adminPage, "categories");
  await expect(card(page, "categories")).toHaveCount(0);
  await expect(undoAll(page)).toBeEnabled();

  await deleteTable(page, "orders");
  await expect(undoAll(page)).toBeDisabled();
  await expect(lastAnswer(page)).toContainText("You made other changes since. Undo those first.");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page, "orders")).toHaveCount(1);
  await undoAll(page).click();
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect.poll(() => storedTableNames(page)).toContain("coupons");
  expect(await storedTableNames(page)).not.toContain("categories");
  await adminPage.context().close();
});

test("AI-07.4 once somebody else changed part of it nothing is taken back, and it says who", async ({
  page,
  browser,
  server,
}) => {
  await applyWishlists(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  await handOverChanges(adminPage, {
    title: "Theirs",
    operations: [{ op: "column.update", id: "users.email", set: { name: "mail" } }],
    undoLabel: "Theirs",
  });
  await expectReview(adminPage, "Theirs");
  await applyChanges(adminPage).click();
  await expect(card(page, "users")).toContainText("mail");
  await expect(card(page, "users")).not.toContainText("email_address");

  await undoAll(page).click();
  await expect(
    page.getByText(`Cannot undo this step: ${admin.name} has changed part of it since.`),
  ).toBeVisible();
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(undoAll(page)).toBeDisabled();
  await expect(lastAnswer(page)).toContainText("Somebody else has changed some of this since");
  // The button is off, so the line with the reason has the focus in its place.
  await expect(lastAnswer(page).locator("[data-suggestion]")).toBeFocused();
  const tableNames = await storedTableNames(page);
  expect(tableNames).toContain("wishlists");
  expect(tableNames).not.toContain("coupons");
  await adminPage.context().close();
});

test("AI-07.4 without a live connection it is applied and taken back as well", async ({ page }) => {
  await refuseLiveConnections(page);
  // Whole diagrams are saved then, so what is on the page counts.
  await openOnlineShop(page);
  await openAgreedAssistant(page);
  turns = [suggest(wishlistOperations), { text: "Done." }];
  await askAssistant(page, "People ask for wishlists.");
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(card(page, "coupons")).toHaveCount(0);
  await undoAll(page).click();
  await expect(lastAnswer(page)).toContainText("Undone:");
  await expect(card(page, "coupons")).toHaveCount(1);
});

test("AI-07.6 Ask again replaces the answer by one about the diagram as it is now, once nothing of it is applied", async ({
  page,
}) => {
  await applyWishlists(page);
  await expect(askAgain(page)).toBeDisabled();
  await expect(lastAnswer(page)).toContainText("Undo the changes before you ask again.");
  await undoAll(page).click();
  await expect(askAgain(page)).toBeEnabled();
  await deleteTable(page, "categories");

  turns = [{ text: "Another answer." }];
  const requestCount = provider.requests.length;
  await askAgain(page).click();
  await expect(lastAnswer(page)).toContainText("Another answer.");
  await expect(chatMessages(page)).toHaveCount(2);
  await expect(viewChanges(page)).toHaveCount(0);
  await expect(assistantButton(page, "Send")).toBeVisible();
  expect(provider.requests).toHaveLength(requestCount + 1);
  const { bodyText } = provider.requests.at(-1)!;
  expect(bodyText).toContain("People ask for wishlists.");
  expect(bodyText).toContain("coupons");
  expect(bodyText).not.toContain("Done.");
  // The table that was deleted since the first answer is not in this question.
  const mentions = (text: string) => text.split("categories").length;
  expect(mentions(bodyText)).toBeLessThan(mentions(provider.requests[0]!.bodyText));
  await expect.poll(() => storedTableNames(page)).not.toContain("categories");
});
