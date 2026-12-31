// The review of changes on the design preview (`?show=changes`): a patch for the online shop, tried
// by the core on the preview's diagram.
import { expect, test, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  hideUnchanged,
  nextReviewStep,
  previousReviewStep,
  reviewBar,
  reviewCounts,
  reviewedColumn,
  reviewedTable,
  reviewList,
  reviewRow,
  reviewStep,
  reviewTitle,
  showLayoutChanges,
} from "./change-review-pages";
import { expectNoAxeViolations } from "./manage-access-pages";

async function openReview(page: Page): Promise<void> {
  // The view moves at once, without a glide to wait for.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${basePath}/d/online-shop?show=changes`);
  await expectReview(page, "Add wishlists");
}

test.describe("the review of changes on the design preview", () => {
  test.use({ viewport: { width: 1600, height: 1000 } });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`PR-03.1 AI-07.2 what is added, changed, removed and the same is told apart, ${colorScheme}`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openReview(page);
      await expect(reviewedTable(page, "wishlists")).toHaveAttribute("data-change", "added");
      await expect(reviewedTable(page, "wishlists")).toHaveCSS("outline-style", "dashed");
      await expect(reviewedTable(page, "users")).toHaveAttribute("data-change", "changed");
      const removedTable = reviewedTable(page, "archived_orders");
      await expect(removedTable).toHaveAttribute("data-change", "removed");
      await expect(removedTable.getByTestId("table-name")).toHaveCSS(
        "text-decoration-line",
        "line-through",
      );

      // Faded: its text is weaker than that of a table that changes.
      const textColor = (tableId: string) =>
        reviewedTable(page, tableId)
          .getByTestId("table-name")
          .evaluate((name) => getComputedStyle(name).color);
      await expect(reviewedTable(page, "payments")).not.toHaveAttribute("data-change");
      expect(await textColor("payments")).not.toBe(await textColor("users"));

      // At 100% every column is drawn.
      await page.keyboard.press("ControlOrMeta+0");
      await reviewRow(page, "last_seen_at").getByRole("button").click();
      const newColumn = reviewedColumn(page, "users.last_seen_at");
      await expect(newColumn).toHaveAttribute("data-change", "added");
      expect(
        await newColumn.evaluate((row) => getComputedStyle(row, "::after").borderTopStyle),
      ).toBe("dashed");
    });

    test(`AI-07.2 axe finds nothing in the review, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openReview(page);
      await showLayoutChanges(page).check();
      await nextReviewStep(page).click();
      await expectNoAxeViolations(page, `the review of changes (${colorScheme})`);
    });
  }

  test("PR-03.2 the list has each change with its old and new value, and the issues", async ({
    page,
  }) => {
    await openReview(page);
    await expect(reviewCounts(page)).toHaveText(
      "6 added, 5 changed, 4 removed and 1 layout change",
    );
    await expect(reviewRow(page, "email renamed to email_address")).toBeVisible();
    await expect(reviewRow(page, /price_cents: \w+ to bigint/)).toHaveCount(1);
    await expect(reviewRow(page, "New issues")).toHaveCount(1);
    await expect(
      reviewRow(page, "wishlists.user_id is a foreign key without an index"),
    ).toHaveCount(1);
    await expect(reviewRow(page, "Solved issues")).toHaveCount(1);
    await expect(reviewRow(page, "archived_orders has no primary key")).toHaveCount(1);
  });

  test("PR-03.2 Previous and Next step through the list, go round, and show each change", async ({
    page,
  }) => {
    await openReview(page);
    const currentRow = reviewList(page).locator('li[aria-current="true"]');
    await expect(reviewStep(page)).toHaveText("");
    await previousReviewStep(page).click();
    await expect(reviewStep(page)).toContainText("15 of 15:");
    await expect(currentRow).toBeInViewport({ ratio: 0.95 });
    await nextReviewStep(page).click();
    await expect(reviewStep(page)).toContainText("1 of 15:");
    await expect(currentRow).toBeInViewport({ ratio: 0.95 });

    await page.keyboard.press("ControlOrMeta+0");
    await reviewRow(page, "last_seen_at").getByRole("button").click();
    await expect(reviewStep(page)).toContainText("Column last_seen_at in users, added");
    await expect(reviewedColumn(page, "users.last_seen_at")).toBeInViewport();
    // A removed table is still there to see.
    await reviewRow(page, "archived_orders").first().getByRole("button").click();
    await expect(reviewedTable(page, "archived_orders")).toBeInViewport();
  });

  test("PR-03.4 layout changes are counted, and listed when they are asked for", async ({
    page,
  }) => {
    await openReview(page);
    await expect(reviewRow(page, "audit_events")).toHaveCount(0);
    await showLayoutChanges(page).check();
    await expect(reviewRow(page, "audit_events")).toContainText("moved");
    await previousReviewStep(page).click();
    await expect(reviewStep(page)).toContainText("16 of 16: Table audit_events, moved");
    await showLayoutChanges(page).uncheck();
    await expect(reviewRow(page, "audit_events")).toHaveCount(0);
    await expect(reviewStep(page)).toHaveText("");
  });

  test("AI-07.2 Escape and Close leave the diagram as it was", async ({ page }) => {
    for (const leave of [() => page.keyboard.press("Escape"), () => closeReview(page).click()]) {
      await openReview(page);
      // Nothing behind it can be reached.
      await expect(page.getByRole("navigation", { name: "Menu" })).toHaveCount(0);
      await leave();
      await expect(changeReview(page)).toHaveCount(0);
      await expect(page.getByTestId("status-bar")).toContainText("17 tables");
      // The region, or the table that is selected in it.
      await expect
        .poll(() =>
          page.evaluate(
            () => document.activeElement?.closest('[data-editor-region="canvas"]') !== null,
          ),
        )
        .toBe(true);
    }
  });

  test("AI-07.2 Apply makes the changes as one undo step", async ({ page }) => {
    await openReview(page);
    await applyChanges(page).click();
    await expect(changeReview(page)).toHaveCount(0);
    await expect(page.locator('[data-table-node="wishlists"]')).toHaveCount(1);
    await expect(page.locator('[data-table-node="archived_orders"]')).toHaveCount(0);
    // One table more, two fewer.
    await expect(page.getByTestId("status-bar")).toContainText("16 tables");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(page.getByTestId("status-bar")).toContainText("17 tables");
    await expect(page.locator('[data-table-node="wishlists"]')).toHaveCount(0);
  });

  test("AI-07.2 the review works by keyboard alone", async ({ page }) => {
    await openReview(page);
    await showLayoutChanges(page).focus();
    await page.keyboard.press("Space");
    await expect(showLayoutChanges(page)).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(hideUnchanged(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(previousReviewStep(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(reviewStep(page)).toContainText("1 of 16:");
    await page.keyboard.press("Tab");
    await expect(closeReview(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(applyChanges(page)).toBeFocused();
  });

  test("AI-07.3 changes that do not fit say why, and cannot be applied", async ({ page }) => {
    // The changes are for the online shop.
    await page.goto(`${basePath}/d/blog?show=changes`);
    await expect(reviewTitle(page)).toHaveText("Add wishlists");
    await expect(page.getByRole("alert")).toContainText("The changes cannot be applied.");
    await expect(applyChanges(page)).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(changeReview(page)).toHaveCount(0);
  });
});

test("AI-07.2 at 320 px the bar wraps, the list is below the canvas, and nothing is cut off", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await openReview(page);
  await nextReviewStep(page).click();
  for (const part of [
    reviewTitle(page),
    reviewCounts(page),
    showLayoutChanges(page),
    reviewStep(page),
    previousReviewStep(page),
    nextReviewStep(page),
    closeReview(page),
    applyChanges(page),
    reviewList(page),
  ]) {
    await expect(part).toBeInViewport({ ratio: 1 });
  }
  const canvasBox = await changeReview(page).locator('[data-editor-region="canvas"]').boundingBox();
  const listBox = await reviewList(page).boundingBox();
  expect(canvasBox!.height).toBeGreaterThan(120);
  expect(listBox!.y).toBeGreaterThanOrEqual(canvasBox!.y + canvasBox!.height - 1);
  for (const element of [reviewBar(page), reviewList(page)]) {
    expect(await element.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
  }
});
