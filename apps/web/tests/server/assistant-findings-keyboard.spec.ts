// The quick actions, the cards of a review, their badges, Review selected and Arrange tables without a mouse
// (AI-01.7, AI-02, AI-04, AI-06.7), against the real binary and a provider inside the test: where the focus
// is after each, and axe on every state in both themes.
import type { Page } from "@playwright/test";

import { applyChanges, changeReview, expectReview } from "../e2e/change-review-pages";
import {
  arrangeButton,
  arrangeCard,
  assistantButton,
  assistantField,
  expectPanelAccessible,
  findingBadge,
  findingCard,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  quickAction,
  reportFindings,
  setAssistant,
  suggestLayout,
  suggestionReviewTitle,
  tabTo,
} from "./assistant-steps";
import { openOnlineShop, storedDocument, storeOnlineShop } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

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
  await page.keyboard.press("Shift+1");
  await openAgreedAssistant(page);
});
test.afterEach(() => provider.close());

const renaming = (title: string, table: string, columnId: string, name: string) => ({
  title,
  reason: `Why: ${title}`,
  tables: [table],
  change: { version: 1, ops: [{ op: "column.update", id: columnId, set: { name } }] },
});
const emailTitle = "The name says too little";
const phoneTitle = "Phones have no country";
const couponTitle = "Codes are written in many ways";
const wordsTitle = "Nobody knows who changed a price";
const findings = [
  renaming(emailTitle, "users", "users.email", "email_address"),
  renaming(phoneTitle, "users", "users.phone", "phone_number"),
  renaming(couponTitle, "coupons", "coupons.code", "coupon_code"),
  { title: wordsTitle, reason: "Somebody has to decide.", tables: ["products"] },
];

const storedColumnNames = async (page: Page): Promise<string[]> =>
  (await storedDocument(page)).document.schema.tables.flatMap(({ columns }) =>
    columns.map(({ name }) => name),
  );

test("AI-02.1 AI-04.2 AI-04.4 AI-04.6 a review is asked for, read, applied and dismissed by keyboard", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await expectPanelAccessible(page, "the quick actions");
  turns = [reportFindings(findings), { text: "I found four things." }];
  await quickAction(page, "Review").focus();
  await page.keyboard.press("Enter");
  await expect(lastAnswer(page)).toContainText("I found four things.");
  await expect(assistantField(page)).toBeFocused();
  await expect(findingCard(page, emailTitle)).toHaveAttribute("data-finding-state", "open");
  await expectPanelAccessible(page, "folded cards");

  await findingTitle(page, emailTitle).focus();
  await page.keyboard.press("Enter");
  await expect(findingTitle(page, emailTitle)).toHaveAttribute("aria-expanded", "true");
  await expect(findingTitle(page, emailTitle)).toBeFocused();
  const apply = assistantButton(page, `Apply: ${emailTitle}`);
  await expect(apply).toBeEnabled();
  await expectPanelAccessible(page, "an open card");
  await tabTo(page, apply);
  await page.keyboard.press("Enter");
  // The card and no button, so a key that is held down does nothing more.
  await expect(findingCard(page, emailTitle)).toBeFocused();
  await expect(findingCard(page, emailTitle)).toHaveAttribute("data-finding-state", "done");
  await expect.poll(() => storedColumnNames(page)).toContain("email_address");
  await expectPanelAccessible(page, "a card that is done");

  // Several of them in one review.
  for (const title of [phoneTitle, couponTitle]) {
    await tabTo(page, findingCard(page, title).getByRole("checkbox"));
    await page.keyboard.press("Space");
    await expect(findingCard(page, title).getByRole("checkbox")).toBeChecked();
  }
  const reviewSelected = assistantButton(page, "Review selected");
  await tabTo(page, reviewSelected);
  await page.keyboard.press("Enter");
  await expectReview(page, suggestionReviewTitle);
  await page.keyboard.press("Escape");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(reviewSelected).toBeFocused();
  await page.keyboard.press("Enter");
  await expectReview(page, suggestionReviewTitle);
  await tabTo(page, applyChanges(page));
  await page.keyboard.press("Enter");
  await expect(changeReview(page)).toHaveCount(0);
  await expect(reviewSelected).toBeFocused();
  await expect
    .poll(() => storedColumnNames(page))
    .toEqual(expect.arrayContaining(["phone_number", "coupon_code"]));

  // The last card that is left: the focus goes to a card, then to Show dismissed.
  await findingTitle(page, wordsTitle).focus();
  await page.keyboard.press("Enter");
  await tabTo(page, assistantButton(page, `Dismiss: ${wordsTitle}`));
  await page.keyboard.press("Enter");
  await expect(findingCard(page, wordsTitle)).toHaveCount(0);
  await expect(findingTitle(page, couponTitle)).toBeFocused();
  await expectPanelAccessible(page, "a dismissed card");
  await tabTo(page, assistantButton(page, "Show 1 dismissed"));
  await page.keyboard.press("Enter");
  await expect(findingTitle(page, emailTitle)).toBeFocused();
});

test("AI-04.2 the badge of a table opens its first card by keyboard", async ({ page }) => {
  turns = [reportFindings(findings), { text: "I found four things." }];
  await quickAction(page, "Review").focus();
  await page.keyboard.press("Enter");
  await expect(lastAnswer(page)).toContainText("I found four things.");
  const badge = findingBadge(page, "coupons");
  await expect(badge).toBeVisible();
  await badge.focus();
  await page.keyboard.press("Enter");
  await expect(findingTitle(page, couponTitle)).toHaveAttribute("aria-expanded", "true");
  await expect(findingTitle(page, couponTitle)).toBeFocused();
});

test("AI-06.7 tables are arranged and put back by keyboard", async ({ page }) => {
  const before = (await storedDocument(page)).document.layout;
  turns = [suggestLayout({ tables: ["coupons"], groups: ["Sales"] }), { text: "Organized." }];
  await page.keyboard.type("Organize the layout.");
  await page.keyboard.press("Enter");
  await expect(lastAnswer(page)).toContainText("Organized.");
  await expectPanelAccessible(page, "the card that arranges");
  await lastAnswer(page).getByRole("button", { name: "coupons", exact: true }).focus();
  await tabTo(page, arrangeButton(page));
  await page.keyboard.press("Enter");
  await expect(arrangeCard(page).getByRole("status")).toContainText("The tables are arranged.");
  await expect(arrangeCard(page)).toBeFocused();
  await expectPanelAccessible(page, "the card once it arranged");
  await expect.poll(async () => (await storedDocument(page)).document.layout).not.toEqual(before);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await storedDocument(page)).document.layout).toEqual(before);
});
