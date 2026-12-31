// What a suggestion takes away is said first (AI-05.2), and the issues it brings and solves are listed
// (AI-05.3), in the message, on a card and in the review, against the real binary and a provider inside
// the test. The page is a member of the shop's team with edit.
import type { Operation } from "@dbtablesketch/core-protocol";
import type { Locator, Page } from "@playwright/test";

import { applyChanges, changeReview, closeReview, expectReview } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import {
  askAssistant,
  assistantButton,
  findingCard,
  findingTitle,
  lastAnswer,
  openAgreedAssistant,
  openAssistantPreview,
  reportFindings,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import { expectNoAxeViolationsInPanel } from "./discussion-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { setUpThroughApi } from "./account-steps";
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
});
test.afterEach(() => provider.close());

type ApiRequest = Parameters<typeof setAssistant>[0];

async function openShop(page: Page, request: ApiRequest): Promise<void> {
  await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
  await openOnlineShop(page);
  await openAgreedAssistant(page);
}

async function askForChanges(page: Page, ...operations: Operation[]): Promise<void> {
  turns = [suggest(operations), { text: "I removed nothing." }];
  await askAssistant(page, "Make the schema smaller.");
  await expect(viewChanges(page)).toBeVisible();
}

const losses = (place: Locator): Locator => place.locator("[data-losses]");
const lost = (place: Locator, kind: string): Locator =>
  losses(place).locator(`[data-lost-kind="${kind}"]`);

/** Whether one element comes before another one on the page. */
const isBefore = async (first: Locator, second: Locator): Promise<boolean> => {
  const [firstBox, secondBox] = [await first.boundingBox(), await second.boundingBox()];
  return firstBox !== null && secondBox !== null && firstBox.y < secondBox.y;
};

const deleteProfiles: Operation = { op: "table.delete", id: "user_profiles" };
const removals: Operation[] = [
  { op: "column.update", id: "users.email", set: { name: "email_address" } },
  deleteProfiles,
  { op: "column.delete", id: "users.phone" },
];

async function expectLossesOfRemovals(place: Locator): Promise<void> {
  await expect(losses(place)).toContainText("These would be lost");
  await expect(lost(place, "table")).toHaveText(/^\s*1 table:\s*user_profiles\s*$/);
  await expect(lost(place, "column")).toContainText("5 columns");
  await expect(lost(place, "column")).toContainText("users.phone");
  await expect(lost(place, "column")).toContainText("user_profiles.birthday");
  await expect(lost(place, "relationship")).toContainText("1 relationship");
  await expect(lost(place, "relationship")).toContainText("user_profiles.user_id to users.id");
  // A renamed column is not lost.
  await expect(losses(place)).not.toContainText("email");
}

test("AI-05.2 the message and the review say what gets lost above the other changes", async ({
  page,
  request,
}) => {
  await openShop(page, request);
  await askForChanges(page, ...removals);
  const answer = lastAnswer(page);
  await expectLossesOfRemovals(answer);
  expect(await isBefore(losses(answer), answer.locator("[data-suggestion-counts]"))).toBe(true);
  await expectNoAxeViolationsInPanel(page, "a suggestion that removes something");

  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await expectLossesOfRemovals(changeReview(page));
  const list = page.getByTestId("change-review-list");
  expect(await isBefore(losses(changeReview(page)), list)).toBe(true);
  // The list scrolls below them.
  await list.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(losses(changeReview(page))).toBeInViewport();
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  // What was applied is no question any more.
  await expect(answer).toContainText("Applied:");
  await expect(losses(answer)).toHaveCount(0);
});

test("AI-05.2 a suggestion that removes nothing says nothing of losses", async ({
  page,
  request,
}) => {
  await openShop(page, request);
  await askForChanges(page, removals[0]!);
  await expect(lastAnswer(page).locator("[data-suggestion-counts]")).toHaveText("1 column changed");
  await expect(losses(lastAnswer(page))).toHaveCount(0);
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await expect(losses(changeReview(page))).toHaveCount(0);
  await closeReview(page).click();
});

test("AI-05.2 a card says what gets lost first, and applies it only once all names were shown", async ({
  page,
  request,
}) => {
  await openShop(page, request);
  const { tables } = (await storedDocument(page)).document.schema as unknown as {
    tables: { id: string; name: string; columns: { name: string }[] }[];
  };
  const [first, ...others] = tables;
  const finding = (title: string, ...ops: Operation[]) => ({
    title,
    reason: `Why: ${title}`,
    tables: [first!.name],
    change: { version: 1, ops },
  });
  const one = finding("Profiles are kept elsewhere", deleteProfiles);
  const many = finding(
    "Only one table is used",
    ...others.map(({ id }): Operation => ({ op: "table.delete", id })),
  );
  const columnCount = others.reduce((count, { columns }) => count + columns.length, 0);
  expect(columnCount).toBeGreaterThan(20);
  turns = [reportFindings([one, many]), { text: "That is all." }];
  await askAssistant(page, "Review this schema.");
  await expect(lastAnswer(page)).toContainText("That is all.");

  await findingTitle(page, one.title).click();
  const card = findingCard(page, one.title);
  await expect(lost(card, "table")).toContainText("user_profiles");
  expect(await isBefore(losses(card), card.locator("[data-finding-changes]"))).toBe(true);
  await expect(assistantButton(page, `Apply: ${one.title}`)).toBeEnabled();

  await findingTitle(page, many.title).click();
  const largeCard = findingCard(page, many.title);
  await expect(lost(largeCard, "column")).toContainText(`${columnCount} columns`);
  await expect(lost(largeCard, "column")).toContainText(`and ${columnCount - 20} more`);
  await expect(assistantButton(page, `Apply: ${many.title}`)).toBeDisabled();
  await largeCard.getByRole("button", { name: "Show all names" }).click();
  await expect(losses(largeCard)).toBeFocused();
  await expect(losses(largeCard)).not.toContainText(" more");
  const lastTable = others.findLast(({ columns }) => columns.length > 0)!;
  await expect(lost(largeCard, "column")).toContainText(
    `${lastTable.name}.${lastTable.columns.at(-1)!.name}`,
  );
  const showMore = largeCard.getByRole("button", { name: /^Show \d+ more/ });
  while ((await showMore.count()) > 0) {
    await showMore.click();
  }
  await expect(assistantButton(page, `Apply: ${many.title}`)).toBeEnabled();
  await expectNoAxeViolationsInPanel(page, "a card that removes something");
});

test("AI-05.3 the message and the review list new and solved issues, and new ones can be applied", async ({
  page,
  request,
}) => {
  await openShop(page, request);
  await askForChanges(
    page,
    {
      op: "column.update",
      id: "orders.user_id",
      set: { type: { name: "text", params: [], array_dims: 0 } },
    },
    { op: "table.delete", id: "archived_orders" },
  );
  const newIssue = "orders.user_id and users.id have different types";
  const solvedIssue = "archived_orders has no primary key";
  const issues = (list: string) => lastAnswer(page).locator(`[data-suggestion-issues=${list}]`);
  await expect(issues("newIssues")).toContainText("Adds 1 issue");
  await expect(issues("newIssues")).toContainText(`Warning: ${newIssue}`);
  await expect(issues("solvedIssues")).toContainText("Solves 1 issue");
  await expect(issues("solvedIssues")).toContainText(`Warning: ${solvedIssue}`);

  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await expect(changeReview(page)).toContainText(newIssue);
  await expect(changeReview(page)).toContainText(solvedIssue);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(issues("newIssues")).toHaveCount(0);
});

test("AI-05.2 AI-05.3 the preview's message says what its review shows", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await openAssistantPreview(page);
  const textsOf = async (place: Locator) =>
    (await losses(place).locator("li").allTextContents()).map((text) =>
      text.replace(/\s+/g, " ").trim(),
    );
  const inMessage = await textsOf(lastAnswer(page));
  const issueTexts = await lastAnswer(page)
    .locator("[data-suggestion-issues] li")
    .allTextContents();
  expect(inMessage).toHaveLength(3);
  await assistantButton(page, "View changes").click();
  await expectReview(page, "Add wishlists");
  expect(await textsOf(changeReview(page))).toEqual(inMessage);
  const list = page.getByTestId("change-review-list");
  for (const text of issueTexts) {
    await expect(list).toContainText(text.replace(/^Warning: /, ""));
  }
});
