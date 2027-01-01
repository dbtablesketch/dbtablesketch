// Steps of the tests of the review of changes (PR-03, AI-08).
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, type Page } from "@playwright/test";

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

/** Hands changes to the open editor as any code in it can (review-hook.ts), and does not wait. */
export async function handOverChanges(page: Page, request: ReviewRequest): Promise<void> {
  await page.evaluate((handedOver) => {
    const reviewWindow = window as unknown as ReviewWindow;
    if (reviewWindow.reviewChanges === undefined) {
      throw new Error("This build does not offer the review to tests");
    }
    reviewWindow.reviewOutcome = reviewWindow.reviewChanges(handedOver);
  }, request);
}

/** What the last handed over changes came to, once it is known. */
export const reviewOutcome = (page: Page): Promise<unknown> =>
  page.evaluate(() => (window as unknown as ReviewWindow).reviewOutcome);

/** Hands over one change of somebody else and applies it at once, as an edit of its own. */
export async function changeAsSomebodyElse(page: Page, change: Operation): Promise<void> {
  await handOverChanges(page, { title: "Theirs", operations: [change], undoLabel: "Theirs" });
  await expectReview(page, "Theirs");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
}
