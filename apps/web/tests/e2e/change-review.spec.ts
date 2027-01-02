// The review of changes over the real editor on the static build (AI-07.3, AI-07.4, AI-08.3,
// PR-03.6): nothing is changed or stored before Apply, and one undo takes all of it back. How it
// follows other people is in tests/server/change-review-live.spec.ts, how it looks in
// change-review-preview.spec.ts and design-parity-change-review.spec.ts.
import type { Operation } from "@dbtablesketch/core-protocol";
import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";
import { readSavedDocumentText } from "./browser-storage";
import { card, clickHeader, tableCount, waitForMenuFocus } from "./canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  handOverChanges,
  nextReviewStep,
  reviewCounts,
  reviewNotice,
  reviewOutcome,
} from "./change-review-pages";
import { crashCore } from "./core-worker-pages";
import {
  blogFileText,
  blogId,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { readWholeBrowserStorage, waitUntilViewIsStored } from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const [usersTable, postsTable] = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id) as [string, string];

const savedState = (page: Page) => page.getByTestId("saved-state");
const selectedNodes = (page: Page) => page.locator(".svelte-flow__node.selected");

/** A new table with a line to users, a new name for posts. */
const operations: Operation[] = [
  {
    op: "table.add",
    table: {
      id: "tags",
      name: "tags",
      columns: [
        {
          id: "tags.id",
          name: "id",
          type: { name: "bigint", params: [], array_dims: 0 },
          primary_key: true,
        },
      ],
    },
  },
  { op: "table.update", id: postsTable, set: { name: "articles" } },
];
const request = {
  title: "Add tags",
  operations,
  undoLabel: "Apply changes from an answer",
};

/** The blog, saved in this browser. */
async function openSavedBlog(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
}

const newTable = (page: Page) => page.locator("[data-table-node]", { hasText: "tags" });

test("PR-03.6 AI-07.3 nothing is changed or stored while it is open, and Close brings the editor back as it was", async ({
  page,
}) => {
  await openSavedBlog(page);
  await clickHeader(page, usersTable);
  await expect(selectedNodes(page)).toHaveCount(1);
  const view = page.locator(".svelte-flow__viewport");
  const viewBefore = await view.getAttribute("style");
  const savedBefore = await savedState(page).innerText();
  await waitUntilViewIsStored(page, blogId);
  const storageBefore = await readWholeBrowserStorage(page);

  for (const leave of [() => closeReview(page).click(), () => page.keyboard.press("Escape")]) {
    // After the first visit it is the Edit button, which has the focus back from its menu.
    const focusedBefore = await page.evaluateHandle(() => document.activeElement);
    await handOverChanges(page, request);
    await expectReview(page, "Add tags");
    await expect(reviewCounts(page)).toHaveText("1 added, 1 changed, 0 removed");
    await expect(page.getByRole("navigation", { name: "Menu" })).toHaveCount(0);
    await nextReviewStep(page).click();
    for (const key of ["Delete", "ControlOrMeta+z", "ControlOrMeta+s", "ControlOrMeta+k", "t"]) {
      await page.keyboard.press(key);
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await leave();
    await expect(changeReview(page)).toHaveCount(0);
    expect(await reviewOutcome(page)).toEqual({ outcome: "closed" });
    await expect(selectedNodes(page)).toHaveCount(1);
    await expect(selectedNodes(page)).toHaveAttribute("data-id", usersTable);
    expect(await view.getAttribute("style")).toBe(viewBefore);
    await expect(tableCount(page)).toContainText("2 tables");
    // The time that has passed is all that may be another.
    expect((await savedState(page).innerText()).split(" ")[0]).toBe(savedBefore.split(" ")[0]);
    await expect
      .poll(() =>
        focusedBefore.evaluate((element) =>
          element === document.body
            ? document.activeElement?.closest('[data-editor-region="canvas"]') !== null
            : document.activeElement === element,
        ),
      )
      .toBe(true);
    // There is no step to undo.
    await page
      .getByRole("navigation", { name: "Menu" })
      .getByRole("button", { name: "Edit" })
      .click();
    await expect(page.getByRole("menuitem", { name: /^Undo/ })).toBeDisabled();
    // An Escape before that clears the selection.
    await waitForMenuFocus(page.getByRole("menu"));
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem")).toHaveCount(0);
  }
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);
});

test("AI-07.4 AI-08.3 Apply makes the changes where the review had them, and one undo takes all of it back", async ({
  page,
}) => {
  await openSavedBlog(page);
  const savedText = await readSavedDocumentText(page, blogId);
  await handOverChanges(page, request);
  await expectReview(page, "Add tags");
  const placeOf = (inReview: boolean) =>
    (inReview ? changeReview(page) : page.locator("body"))
      .locator(".svelte-flow__node", { has: newTable(page) })
      .evaluate((node) => node.style.transform);
  const placeInReview = await placeOf(true);
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  expect(await reviewOutcome(page)).toEqual({ outcome: "applied" });

  await expect(tableCount(page)).toContainText("3 tables");
  await expect(newTable(page)).toBeInViewport({ ratio: 1 });
  expect(await placeOf(false)).toBe(placeInReview);
  await expect(card(page, postsTable)).toContainText("articles");
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
  expect(await readSavedDocumentText(page, blogId)).toBe(savedText);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(tableCount(page)).toContainText("2 tables");
  await expect(newTable(page)).toHaveCount(0);
  await expect(card(page, postsTable)).toContainText("posts");
  await expect(page.getByText("Undone: Apply changes from an answer").first()).toBeAttached();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(tableCount(page)).toContainText("3 tables");
});

test("AI-07.3 changes that do not run are refused with the reason, and nothing opens", async ({
  page,
}) => {
  await openSavedBlog(page);
  await handOverChanges(page, {
    ...request,
    operations: [...operations, { op: "table.delete", id: "nobody" }],
  });
  expect(await reviewOutcome(page)).toEqual({
    outcome: "refused",
    reason: "Change 3 cannot be made: Table nobody does not exist",
    operationIndex: 2,
  });
  await expect(changeReview(page)).toHaveCount(0);
  await expect(tableCount(page)).toContainText("2 tables");
});

test("CR-02.4 a core that starts again closes the review with a word", async ({ page }) => {
  await openSavedBlog(page);
  await handOverChanges(page, request);
  await expectReview(page, "Add tags");
  await expect(reviewNotice(page)).toHaveText("");
  await crashCore(page);
  await expect(changeReview(page)).toHaveCount(0);
  await expect(
    page.getByText("The review was closed, because the diagram was opened again.").first(),
  ).toBeVisible();
  expect(await reviewOutcome(page)).toEqual({ outcome: "closed" });
  await expect(tableCount(page)).toContainText("2 tables");
});
