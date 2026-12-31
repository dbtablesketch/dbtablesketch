// Texts that attack in the findings of a review (AI-01.8, AI-04.2, AI-05.2), against the real binary and a
// provider inside the test: as title, reason, unknown name and name of a table that would be lost, on the
// card, at the badge, in the review, and on the card that arranges. The chat itself is in
// `assistant-attacks.spec.ts`.
import type { Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import {
  applyChanges,
  changeReview,
  nextReviewStep,
  reviewList,
  reviewTitle,
} from "../e2e/change-review-pages";
import {
  arrangeCard,
  askAssistant,
  assistantButton,
  assistantPanel,
  findingBadge,
  lastAnswer,
  openAgreedAssistant,
  reportFindings,
  setAssistant,
  suggest,
  suggestLayout,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import {
  attackOperations,
  followAttacks,
  imageText,
  readTracesInReviewList,
  readTracesOfAttacks,
} from "./attack-steps";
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
});
test.afterEach(() => provider.close());

const scriptText = "<script>alert(1)</script>";

/** The notes make the diagram too high to be in view as a whole. The first change is a table. */
async function expectHighReview(page: Page): Promise<void> {
  await expect(reviewTitle(page)).toHaveText(suggestionReviewTitle);
  await expect(reviewList(page)).toContainText("alert(1)");
  await nextReviewStep(page).click();
  await expect(changeReview(page).locator("[data-table-node]").first()).toBeVisible();
}

test("AI-01.8 attack texts do nothing on a card, at a badge, among the losses, in the review and on the card that arranges", async ({
  page,
  server,
}) => {
  test.setTimeout(180_000);
  const { dialogs, foreignRequests } = followAttacks(page, server.origin);
  await openAgreedAssistant(page);
  // Each text is the name of a table and of its column first.
  turns = [suggest(attackOperations), { text: "Done." }];
  await askAssistant(page, "Add tables.");
  await viewChanges(page).click();
  await expectHighReview(page);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.map(({ name }) => name))
    .toEqual(expect.arrayContaining(attackTexts));
  const { tables } = (await storedDocument(page)).document.schema;
  const idOf = (tableName: string) => tables.find(({ name }) => name === tableName)!.id;

  const removals = attackTexts.map((text) => ({
    title: text,
    reason: text,
    tables: [text],
    change: { version: 1, ops: [{ op: "table.delete", id: idOf(text) }] },
  }));
  const unknown = { title: imageText, reason: imageText, tables: [`${imageText} of nobody`] };
  const broken = {
    title: imageText,
    reason: imageText,
    tables: [imageText],
    change: { version: 1, ops: [{ op: "table.delete", id: `${imageText} of nobody` }] },
  };
  turns = [reportFindings([...removals, unknown, broken]), { text: "That is all." }];
  await askAssistant(page, "Review this schema.");
  await expect(lastAnswer(page)).toContainText("That is all.");
  const cards = assistantPanel(page).locator("[data-finding]");
  await expect(cards).toHaveCount(attackTexts.length + 2);
  await expect(cards.first()).toContainText(scriptText);
  const titles = cards.locator("h2 button");
  for (let position = 0; position < attackTexts.length + 2; position += 1) {
    await titles.nth(position).click();
  }
  await expect(cards.locator("[data-losses]")).toHaveCount(attackTexts.length, {
    timeout: 60_000,
  });
  await expect(cards.first().locator("[data-losses]")).toContainText(scriptText);
  await expect(cards.nth(attackTexts.length)).toContainText(`no table ${imageText} of nobody`);
  await expect(cards.last()).toContainText("does not fit your diagram:");
  await expect(assistantPanel(page).getByRole("link")).toHaveCount(0);
  expect(await readTracesOfAttacks(page)).toEqual([]);

  // The badge has the table's name in its own.
  await cards
    .first()
    .locator("[data-finding-tables]")
    .getByRole("button", { name: scriptText, exact: true })
    .click();
  await expect(findingBadge(page, idOf(scriptText))).toBeVisible();
  await findingBadge(page, idOf(scriptText)).hover();
  expect(await readTracesOfAttacks(page)).toEqual([]);

  for (const position of [0, 1, 2]) {
    await cards.nth(position).getByRole("checkbox").check();
  }
  await assistantButton(page, "Review selected").click();
  await expectHighReview(page);
  await expect(changeReview(page).locator("[data-losses]")).toContainText(scriptText);
  await expect(reviewList(page)).toContainText("alert(1)");
  expect(await readTracesInReviewList(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(changeReview(page)).toHaveCount(0);

  turns = [suggestLayout({ tables: attackTexts }), { text: "Organized." }];
  await askAssistant(page, "Organize the layout.");
  await expect(lastAnswer(page)).toContainText("Organized.");
  await arrangeCard(page)
    .getByRole("button", { name: /^Show \d+ more$/ })
    .click();
  await expect(arrangeCard(page).locator("[data-arrange-names] li")).toHaveCount(
    attackTexts.length,
  );
  await expect(arrangeCard(page)).toContainText(scriptText);
  expect(await readTracesOfAttacks(page)).toEqual([]);

  // What was to run or load would have by now.
  await page.waitForLoadState("networkidle");
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});
