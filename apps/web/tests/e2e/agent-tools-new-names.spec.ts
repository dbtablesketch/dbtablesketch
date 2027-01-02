// The page's tools in a browser that has the new names alone (MC-08.1, MC-08.2, MC-08.3, MC-08.8), as
// Chrome has them from 162 on. With the old names beside them: agent-tools-both-names.spec.ts. What
// the tools do is tested with the old names, in the spec file of each.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";
import { hasBrowserTools, idOf, textBetweenMarks } from "./agent-tools-pages";
import { tableCount } from "./canvas-behavior-pages";
import { changeReview, closeReview, expectReview, reviewCounts } from "./change-review-pages";
import {
  blogId,
  openBlogFromTheList,
  saveInBrowser,
  withoutFileSystemAccess,
} from "./diagram-files";
import { linkSql } from "./diagram-links-pages";
import { autosaveOffStorageState } from "./first-visit-answered";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import {
  callKeptNewTool,
  callNewTool,
  expectNewTools,
  giveNewToolNames,
  keepNewTool,
  newToolAnnotations,
} from "./new-tool-names";
import { readWholeBrowserStorage, waitUntilViewIsStored } from "./version-pages";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

/** The tools of a diagram that has a table, sorted. */
const diagramTools = ["get_dialect_rules", "get_schema", "suggest_changes"];

/** Markdown for AI of the whole blog, as File > Export writes it (EX-10). */
const blogMarkdown = (
  JSON.parse(
    readFileSync(
      new URL("../../../../packages/core-protocol/fixtures/export/blog.json", import.meta.url),
      "utf8",
    ),
  ) as { format: string; scope: unknown; text: string }[]
).find(({ format, scope }) => format === "markdown_ai" && scope === "all")!.text;

/** The blog, saved in this browser, with its tools there. */
async function openSavedBlog(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await expectNewTools(page, diagramTools);
}

test.beforeEach(({ page }) => giveNewToolNames(page));

test("MC-08.1 the start page offers open_schema under the new names, and it opens the diagram", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await expectNewTools(page, ["open_schema"]);
  expect(await hasBrowserTools(page)).toBe(false);

  const answer = await callNewTool(page, "open_schema", { ddl: linkSql });
  expect(answer).toContain("new PostgreSQL diagram with 2 tables");
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/[^/?#]+$`));
  await expectTablesInStatusBar(page, 2);
  await expectNewTools(page, diagramTools);
});

test("MC-08.1 a diagram offers its tools under the new names until it is left", async ({
  page,
}) => {
  await openSavedBlog(page);
  await keepNewTool(page, "get_schema");

  // The editor stays open behind its docs, but nobody sees it there.
  await page.getByRole("banner").getByRole("link", { name: "Docs", exact: true }).click();
  await expect(page).toHaveURL(/\/docs$/);
  await expectNewTools(page, []);
  expect(await callKeptNewTool(page)).toBe("NotFoundError");

  await page.goBack();
  await expectNewTools(page, diagramTools);
});

test("MC-08.2 get_schema answers the diagram's text under the new names", async ({ page }) => {
  await openSavedBlog(page);
  expect(textBetweenMarks(await callNewTool(page, "get_schema", {}))).toBe(blogMarkdown);
});

test("MC-08.3 suggest_changes opens the review under the new names and changes nothing", async ({
  page,
}) => {
  await openSavedBlog(page);
  const schemaText = await callNewTool(page, "get_schema", { with_ids: true });
  await waitUntilViewIsStored(page, blogId);
  const storageBefore = await readWholeBrowserStorage(page);

  const answer = await callNewTool(page, "suggest_changes", {
    title: "Call posts articles",
    patch: {
      ops: [
        {
          op: "table.update",
          id: idOf(textBetweenMarks(schemaText), "table posts"),
          set: { name: "articles" },
        },
      ],
    },
  });
  expect(answer).toContain("The person decides");
  await expectReview(page, "Call posts articles");
  await expect(reviewCounts(page)).toHaveText("0 added, 1 changed, 0 removed");
  expect(await callNewTool(page, "get_schema", { with_ids: true })).toContain("### posts");

  await closeReview(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  await expect(tableCount(page)).toContainText("2 tables");
  expect(await readWholeBrowserStorage(page)).toBe(storageBefore);
});

test("MC-08.8 each tool says under the new names whether it only reads and holds what people typed", async ({
  page,
}) => {
  await page.goto(`${basePath}/`);
  await expectNewTools(page, ["open_schema"]);
  expect(await newToolAnnotations(page)).toEqual({
    open_schema: { effectHint: "modifies", outputTrustHint: "trusted", audienceHint: "user" },
  });
  await openSavedBlog(page);
  expect(await newToolAnnotations(page)).toEqual({
    get_dialect_rules: { effectHint: "none", outputTrustHint: "trusted", audienceHint: "user" },
    get_schema: { effectHint: "none", outputTrustHint: "untrusted", audienceHint: "user" },
    suggest_changes: {
      effectHint: "modifies",
      outputTrustHint: "untrusted",
      audienceHint: "user",
    },
  });
});
