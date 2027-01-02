// `suggest_changes` on the static build (MC-08.3, MC-08.4): an agent's changes open the review over
// the diagram, and only the person applies them. The levels and a live diagram are in
// tests/server/agent-suggest-changes.spec.ts.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import {
  browserWithTools,
  callTool,
  expectNoTool,
  expectTool,
  giveTestTool,
  listedToolNames,
  readingToolNames,
  testToolName,
} from "./agent-tools-pages";
import { readSavedDocumentText } from "./browser-storage";
import { card, tableCount } from "./canvas-behavior-pages";
import {
  applyChanges,
  changeReview,
  closeReview,
  expectReview,
  reviewCounts,
  reviewTitle,
} from "./change-review-pages";
import {
  blogFileText,
  blogId,
  createEmptyDiagram,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";
import { compareWithCurrent, exitCompare } from "./version-compare-pages";
import {
  openHistoryTab,
  openVersionPreview,
  readWholeBrowserStorage,
  tagVersion,
  waitUntilViewIsStored,
} from "./version-pages";

test.use({
  launchOptions: browserWithTools,
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const toolName = "suggest_changes";
/** Every tool the app may ever offer (MC-08.3): none applies, saves, shares, exports or deletes. */
const toolNames = ["get_dialect_rules", "get_schema", "open_schema", "suggest_changes"];

const [, postsTable] = (
  JSON.parse(blogFileText) as { schema: { tables: { id: string }[] } }
).schema.tables.map((table) => table.id) as [string, string];

const tagsTable = {
  op: "table.add",
  table: {
    id: "tags",
    name: "tags",
    columns: [{ id: "tags.id", name: "id", type: { name: "bigint", params: [], array_dims: 0 } }],
  },
};
const suggestion = {
  title: "Add tags",
  patch: {
    ops: [tagsTable, { op: "table.update", id: postsTable, set: { name: "articles" } }],
  },
};

const savedState = (page: Page) => page.getByTestId("saved-state");
const undoItem = (page: Page) => page.getByRole("menuitem", { name: /^Undo/ });
const openEditMenu = (page: Page) =>
  page.getByRole("navigation", { name: "Menu" }).getByRole("button", { name: "Edit" }).click();

/** The blog, saved in this browser, with its tools there. */
async function openSavedBlog(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await expectTool(page, toolName);
}

test("MC-08.3 the changes are shown and nothing is made, stored or undoable before Apply", async ({
  page,
}) => {
  await openSavedBlog(page);
  const savedBefore = await savedState(page).innerText();
  await waitUntilViewIsStored(page, blogId);
  const storageBefore = await readWholeBrowserStorage(page);

  const answer = await callTool(page, toolName, suggestion);
  expect(answer).toContain("1 added, 1 changed, 0 removed. The diagram is as it was.");
  expect(answer).toContain("The person decides");
  await expectReview(page, "Add tags");
  await expect(reviewCounts(page)).toHaveText("1 added, 1 changed, 0 removed");
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);

  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(tableCount(page)).toContainText("2 tables");
  // The time that has passed is all that may be another.
  expect((await savedState(page).innerText()).split(" ")[0]).toBe(savedBefore.split(" ")[0]);
  await openEditMenu(page);
  await expect(undoItem(page)).toBeDisabled();
  await page.keyboard.press("Escape");
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);
});

test("MC-08.3 the person applies the changes, saves nothing by it, and one undo takes all back", async ({
  page,
}) => {
  await openSavedBlog(page);
  const savedText = await readSavedDocumentText(page, blogId);
  await callTool(page, toolName, suggestion);
  await expectReview(page, "Add tags");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(tableCount(page)).toContainText("3 tables");
  await expect(card(page, postsTable)).toContainText("articles");
  await expect(savedState(page)).toHaveText(/^unsaved changes/);
  expect(await readSavedDocumentText(page, blogId)).toBe(savedText);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(tableCount(page)).toContainText("2 tables");
  await expect(card(page, postsTable)).toContainText("posts");
  await expect(page.getByText("Undone: Apply changes from an agent").first()).toBeAttached();
});

test("MC-08.3 an empty diagram offers these four tools, and no others exist", async ({ page }) => {
  await page.goto(`${basePath}/`);
  await expectTool(page, "open_schema");
  expect(await listedToolNames(page)).toEqual(["open_schema"]);
  await createEmptyDiagram(page, { listAddress: `${basePath}/`, diagramName: "Shop" });
  await expectTool(page, toolName);
  await expectTool(page, "open_schema");
  expect(await listedToolNames(page)).toEqual(toolNames);
});

test("MC-08.4 a patch that does not run names the operation and the reason, and shows nothing", async ({
  page,
}) => {
  await openSavedBlog(page);
  const { ops } = suggestion.patch;
  expect(
    await callTool(page, toolName, {
      title: "Delete a table",
      patch: { ops: [...ops, { op: "table.delete", id: "nobody" }] },
    }),
  ).toMatch(
    /^does_not_run: Change 3 cannot be made: Table nobody does not exist\nChange 3 is the operation table\.delete/,
  );
  // What the review could not show is refused, also beside changes that run.
  for (const operation of [
    { op: "diagram.update", set: { name: "Mine" } },
    { op: "settings.update", set: {} },
    { op: "dialect.change", dialect: "mysql" },
    { op: "records.set", table_id: postsTable, records: null },
  ]) {
    const answer = await callTool(page, toolName, {
      title: "More than a review shows",
      patch: { ops: [...ops, operation] },
    });
    expect(answer, operation.op).toMatch(/^does_not_run: Change 3 /);
    expect(answer).toContain(`the operation ${operation.op}`);
  }
  await expect(changeReview(page)).toHaveCount(0);
  await expect(tableCount(page)).toContainText("2 tables");
});

test("MC-08.4 an open review is not replaced, and the agent is told that one is waiting", async ({
  page,
}) => {
  await openSavedBlog(page);
  await callTool(page, toolName, suggestion);
  await expectReview(page, "Add tags");
  const another = {
    title: "Delete posts",
    patch: { ops: [{ op: "table.delete", id: postsTable }] },
  };
  expect(await callTool(page, toolName, another)).toMatch(/^review_open: /);
  await expect(reviewTitle(page)).toHaveText("Add tags");
  await expect(reviewCounts(page)).toHaveText("1 added, 1 changed, 0 removed");

  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  // The relationship of posts goes with the table.
  expect(await callTool(page, toolName, another)).toContain("0 added, 0 changed, 2 removed");
  await expectReview(page, "Delete posts");
});

test("MC-08.4 it is not offered over a comparison, while presenting and in a version's preview", async ({
  page,
}) => {
  await giveTestTool(page);
  await openSavedBlog(page);
  await tagVersion(page, "First draft");
  await openHistoryTab(page);
  await compareWithCurrent(page, "First draft");
  await expectNoTool(page, toolName);
  // The diagram's other tools stay.
  await expectTool(page, testToolName);
  await exitCompare(page).click();
  await expectTool(page, toolName);

  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expectNoTool(page, toolName);
  await page.keyboard.press("Escape");
  await expectTool(page, toolName);

  const versionPage = await openVersionPreview(page, "First draft");
  expect(await listedToolNames(versionPage)).not.toContain(toolName);
});

test("MC-08.4 it goes to the tab that edits the diagram", async ({ page, context }) => {
  await openSavedBlog(page);
  const secondTab = await context.newPage();
  await giveTestTool(secondTab);
  await secondTab.goto(`${basePath}/d/${blogId}`);
  await expect(secondTab.getByTestId("read-only-banner")).toBeVisible();
  await expectTool(secondTab, testToolName);
  expect(await listedToolNames(secondTab)).toEqual([...readingToolNames, testToolName]);

  await secondTab.getByRole("button", { name: "Edit here" }).click();
  await expectTool(secondTab, toolName);
  await expectNoTool(page, toolName);
});

test("MC-08.4 a file from a newer version is read-only and does not offer it", async ({ page }) => {
  await giveTestTool(page);
  await withoutFileSystemAccess(page);
  await page.goto(`${basePath}/`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Open file" }).click();
  await (
    await chooser
  ).setFiles({
    name: "blog.dbts.json",
    mimeType: "application/json",
    buffer: readFileSync(
      new URL(
        "../../../../packages/file-format/fixtures/newer/blog-version-10.dbts.json",
        import.meta.url,
      ),
    ),
  });
  await expect(
    page.getByRole("complementary", { name: "File from a newer version" }),
  ).toContainText("read-only");
  await expectTool(page, testToolName);
  expect(await listedToolNames(page)).toEqual([...readingToolNames, testToolName]);
});
