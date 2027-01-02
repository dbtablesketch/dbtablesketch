// The whole way of Take to your AI (AI-10, AI-08.3) as steps with their checks: copy, ask, paste, look,
// apply and undo. The static build, a server's playground and a server's own diagrams run the same ones.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type Page } from "@playwright/test";

import { readAnswerText } from "./answer-fixtures";
import { nodePosition, tableNode } from "./canvas-diagrams";
import { allowClipboard } from "./clipboard-steps";
import {
  applyChanges,
  changeReview,
  expectReview,
  reviewCounts,
  reviewRow,
} from "./change-review-pages";
import {
  answerField,
  answerReviewTitle,
  answerUndoLabel,
  copyTaken,
  openTakeToAi,
  questionField,
  readClipboard,
  showChanges,
  takeToAiDialog,
} from "./take-to-ai-pages";

const question = "Where do I keep what somebody wishes for?";
/** The chat's answer: two new tables with three relationships, for the shop on PostgreSQL. */
const answerText = readAnswerText("changes/new-tables.postgresql.md");
/** The new tables of the answer, by the names a person sees. */
export const wishedTables = ["wishlists", "wishlist_items"] as const;

type Place = { x: number; y: number };
export type WishedPlaces = Record<(typeof wishedTables)[number], Place>;

/** The ids of the shop's own objects that the relationships of the answer name. */
function idsNamedInAnswer(): string[] {
  const [, block = ""] = /^```json\n([\s\S]*?)^```$/m.exec(answerText) ?? [];
  const { ops } = JSON.parse(block) as { ops: Operation[] };
  const ids = ops.flatMap((operation) =>
    operation.op === "relationship.add"
      ? [operation.relationship.from, operation.relationship.to].flatMap((end) => [
          end.table_id,
          ...end.column_ids,
        ])
      : [],
  );
  return [...new Set(ids)].filter((id) => !id.startsWith("new_"));
}

/** Copies the text with a question, which has every id the answer needs, and pastes the answer. */
export async function askAndPaste(page: Page): Promise<void> {
  await allowClipboard(page.context());
  await openTakeToAi(page);
  await questionField(page).fill(question);
  await copyTaken(page).click();
  await expect(copyTaken(page)).toHaveText("Copied");
  const copiedText = await readClipboard(page);
  expect(copiedText).toContain(`\nMY QUESTION\n${question}\n`);
  const namedIds = idsNamedInAnswer();
  expect(namedIds.length).toBeGreaterThan(0);
  for (const id of namedIds) {
    expect(copiedText).toContain(`: \`${id}\``);
  }

  await page.evaluate((text) => navigator.clipboard.writeText(text), answerText);
  await answerField(page).click();
  await page.keyboard.press("ControlOrMeta+v");
  await expect(answerField(page)).toHaveValue(answerText);
  await showChanges(page).click();
}

/** Looks at the review of the pasted answer; returns where it has the new tables. */
export async function lookAtReview(page: Page): Promise<WishedPlaces> {
  await expectReview(page, answerReviewTitle);
  await expect(takeToAiDialog(page)).toHaveCount(0);
  await expect(reviewCounts(page)).toContainText("0 changed, 0 removed");
  for (const name of wishedTables) {
    await expect(reviewRow(page, name).first()).toBeVisible();
  }
  const placeInReview = (name: string) =>
    nodePosition(
      changeReview(page).locator(".svelte-flow__node", {
        has: page.getByTestId("table-name").getByText(name, { exact: true }),
      }),
    );
  return {
    wishlists: await placeInReview("wishlists"),
    wishlist_items: await placeInReview("wishlist_items"),
  };
}

/** Applies the open review: the new tables are on the canvas where the review had them (AI-08.3). */
export async function applyReviewed(page: Page, places: WishedPlaces): Promise<void> {
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  for (const name of wishedTables) {
    await expect(tableNode(page, name)).toBeVisible();
    expect(await nodePosition(tableNode(page, name)), name).toEqual(places[name]);
  }
}

/** One undo takes back the whole answer. */
export async function undoApplied(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByText(`Undone: ${answerUndoLabel}`).first()).toBeAttached();
  for (const name of wishedTables) {
    await expect(tableNode(page, name)).toHaveCount(0);
  }
}
