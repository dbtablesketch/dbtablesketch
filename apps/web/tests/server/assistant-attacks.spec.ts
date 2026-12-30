// Texts that attack, from the provider and from the person (AI-01.8), against the real binary and a
// provider inside the test: in the chat, in the line of counts, in the review and in the diagram once the
// changes are applied. The preview has each text alone on both sides (`assistant-preview.spec.ts`).
import type { Operation } from "@dbtablesketch/core-protocol";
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
  askAssistant,
  assistantButton,
  assistantPanel,
  chatMessages,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
} from "./assistant-steps";
import { followAttacks, readTracesOfAttacks } from "./attack-steps";
import { openOnlineShop, storedDocument, storeOnlineShop } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

/** What the model does, a turn for each request; the test fills it before it asks. */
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

const imageText = "<img src=x onerror=alert(1)>";

/** Each text as the name and the comment of a table and of its column, and as a note. */
const attackOperations: Operation[] = attackTexts.flatMap((text, number): Operation[] => [
  {
    op: "table.add",
    table: {
      id: `new_table_${number}`,
      name: text,
      comment: text,
      columns: [
        {
          id: `new_column_${number}`,
          name: text,
          comment: text,
          type: { name: "bigint", params: [], array_dims: 0 },
        },
      ],
    },
  },
  { op: "note.add", note: { id: `new_note_${number}`, name: text, content: text } },
]);

/** Scrolls through the whole list, of which only the rows near the view are drawn. */
async function readTracesInReviewList(page: Page): Promise<string[]> {
  const traces: string[] = [];
  let isAtEnd = false;
  while (!isAtEnd) {
    traces.push(...(await readTracesOfAttacks(page)));
    isAtEnd = await reviewList(page).evaluate(async (list) => {
      const scrollTopBefore = list.scrollTop;
      list.scrollTop += list.clientHeight;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return list.scrollTop === scrollTopBefore;
    });
  }
  return traces;
}

test("AI-01.8 attack texts do nothing in the chat, the counts, the review, the diagram and its undo step", async ({
  page,
  server,
}) => {
  test.setTimeout(120_000);
  const { dialogs, foreignRequests } = followAttacks(page, server.origin);
  await openAgreedAssistant(page);
  const allTexts = attackTexts.join("\n\n");
  turns = [
    suggest(attackOperations),
    // The core's reason has the id that the model wrote.
    suggest([{ op: "table.delete", id: imageText }]),
    { text: allTexts },
  ];
  await askAssistant(page, allTexts);
  const counts = lastAnswer(page).locator("[data-suggestion-counts]");
  await expect(counts).toContainText(`${attackTexts.length} tables added`);
  await expect(counts).toContainText(`${attackTexts.length} notes added`);
  await expect(lastAnswer(page).locator("[data-left-out]")).toContainText(imageText);
  for (const message of await chatMessages(page).all()) {
    await expect(message).toContainText("<script>alert(1)</script>");
  }
  await expect(assistantPanel(page).getByRole("link")).toHaveCount(0);
  expect(await readTracesOfAttacks(page)).toEqual([]);

  await viewChanges(page).click();
  await expect(reviewTitle(page)).toHaveText(suggestionReviewTitle);
  // It opens at the middle of what is new, where the notes are, and only what is in view is drawn.
  const reviewedTables = changeReview(page).locator("[data-table-node]");
  await changeReview(page).getByRole("button", { name: "Fit to view" }).click();
  await expect(reviewedTables.first()).toBeVisible();
  await expect(reviewList(page)).toContainText("alert(1)");
  await nextReviewStep(page).click();
  expect(await readTracesInReviewList(page)).toEqual([]);

  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect
    .poll(async () => (await storedDocument(page)).document.schema.tables.map(({ name }) => name))
    .toEqual(expect.arrayContaining(attackTexts));
  await page.getByRole("button", { name: "Fit to view" }).click();
  expect(await readTracesOfAttacks(page)).toEqual([]);

  // The name of a table is a button now, with the same characters.
  turns = [{ text: `The table is \`${imageText}\`.` }];
  await askAssistant(page, "Which table has an image?");
  await lastAnswer(page).getByRole("button", { name: imageText, exact: true }).click();
  await expect(page.locator(".svelte-flow__node.selected")).toHaveCount(1);
  expect(await readTracesOfAttacks(page)).toEqual([]);

  await assistantButton(page, "Undo all").click();
  await expect(assistantPanel(page)).toContainText("Undone:");
  await expect(assistantButton(page, imageText)).toHaveCount(0);
  expect(await readTracesOfAttacks(page)).toEqual([]);

  // What was to run or load would have by now.
  await page.waitForLoadState("networkidle");
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test("AI-01.8 Copy gives exactly the text of a code block, also of a long one", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await openAgreedAssistant(page);
  const shortCode = `SELECT '${imageText}'\n\n\t  FROM "users"; -- \`a\` & &amp; [a](https://other.example)  `;
  const longCode = Array.from({ length: 100 }, (_, number) => `  SELECT ${number}; -- *a*`).join(
    "\n",
  );
  turns = [
    {
      text: `One:\n\n\`\`\`sql\n${shortCode}\n\`\`\`\n\nTwo:\n\n~~~\n${longCode}\n~~~\n\nThe end.`,
    },
  ];
  await askAssistant(page, "Show me code.");
  await expect(lastAnswer(page)).toContainText("The end.");
  const copyButtons = assistantButton(page, "Copy");
  await expect(copyButtons).toHaveCount(2);
  for (const [position, code] of [shortCode, longCode].entries()) {
    await copyButtons.nth(position).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  }
});
