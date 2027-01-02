// Steps of the tests of the review of changes (PR-03, AI-08).
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type Page } from "@playwright/test";

import { isServerPublished } from "../published-server";
import { browserWithTools, callTool, expectTool } from "./agent-tools-pages";

export const changeReview = (page: Page) => page.locator("[data-change-review]");
export const reviewBar = (page: Page) => page.getByRole("banner", { name: "Review changes" });
export const reviewTitle = (page: Page) => page.getByTestId("change-review-title");
export const reviewCounts = (page: Page) => page.getByTestId("change-review-counts");
/** What the last step went to, as a screen reader hears it. */
export const reviewStep = (page: Page) => page.getByTestId("change-review-step");
export const reviewRefusal = (page: Page) => page.getByTestId("change-review-refusal");
export const reviewList = (page: Page) => page.getByTestId("change-review-list");
/** The list's rows with this text, headings too. */
export const reviewRow = (page: Page, text: string | RegExp) =>
  reviewList(page).locator("li[data-row-key]", { hasText: text });

const barButton = (page: Page, name: string) =>
  reviewBar(page).getByRole("button", { name, exact: true });
export const nextReviewStep = (page: Page) => barButton(page, "Next change");
export const previousReviewStep = (page: Page) => barButton(page, "Previous change");
export const applyChanges = (page: Page) => barButton(page, "Apply");
export const closeReview = (page: Page) => barButton(page, "Close");
export const hideUnchanged = (page: Page) => page.getByRole("checkbox", { name: "Hide unchanged" });
export const showLayoutChanges = (page: Page) =>
  page.getByRole("checkbox", { name: "Show layout changes" });

export const reviewedTable = (page: Page, tableId: string) =>
  changeReview(page).locator(`[data-table-node="${tableId}"]`);
export const reviewedColumn = (page: Page, columnId: string) =>
  changeReview(page).locator(`[data-column-row="${columnId}"]`);

/** The review is open and its canvas is drawn. */
export async function expectReview(page: Page, title: string): Promise<void> {
  await expect(reviewTitle(page)).toHaveText(title);
  await expect(changeReview(page).locator("[data-table-node]").first()).toBeVisible();
  await expect(page.getByTestId("drawing-progress")).toHaveCount(0);
}
export const reviewNotice = (page: Page) => page.getByTestId("change-review-notice");

/** What the editor's `ChangeReviewState.show` takes. */
export type ReviewRequest = { title: string; operations: Operation[]; undoLabel: string };
type ReviewWindow = {
  reviewChanges?: (request: ReviewRequest) => Promise<unknown>;
  reviewOutcome?: Promise<unknown>;
};

/** For `test.use` of a spec that hands changes over to a server: the browser that can (MC-08). */
export const browserThatHandsOver = isServerPublished ? { launchOptions: browserWithTools } : {};

/**
 * Hands changes to the open editor as any code in it can (review-hook.ts), and does not wait. A
 * published server has no such hook, so there they come from an agent in the browser, who may suggest
 * to whoever can edit (MC-08.3).
 */
export async function handOverChanges(page: Page, request: ReviewRequest): Promise<void> {
  if (isServerPublished) {
    await expectTool(page, "suggest_changes");
    const { title, operations } = request;
    await callTool(page, "suggest_changes", { title, patch: { version: 1, ops: operations } });
    return;
  }
  await page.evaluate((handedOver) => {
    const reviewWindow = window as unknown as ReviewWindow;
    if (reviewWindow.reviewChanges === undefined) {
      throw new Error("This build does not offer the review to tests");
    }
    reviewWindow.reviewOutcome = reviewWindow.reviewChanges(handedOver);
  }, request);
}

/** The name that the undo step of handed over changes has: an agent cannot choose it. */
export const nameOfHandedOverStep = (undoLabel: string): string =>
  isServerPublished ? "Apply changes from an agent" : undoLabel;

/** What the last handed over changes came to, once it is known; a published server cannot say it. */
export const reviewOutcome = (page: Page): Promise<unknown> =>
  page.evaluate(() => (window as unknown as ReviewWindow).reviewOutcome);

/** What they came to in a spec that runs on a published server too, where an agent is not told. */
export async function expectReviewOutcome(
  page: Page,
  outcome: "applied" | "closed",
): Promise<void> {
  if (!isServerPublished) {
    expect(await reviewOutcome(page)).toEqual({ outcome });
  }
}

/** Hands over one change of somebody else and applies it at once, as an edit of its own. */
export async function changeAsSomebodyElse(page: Page, change: Operation): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations: [change], undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}
