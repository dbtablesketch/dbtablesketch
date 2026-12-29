// The tools that read on the static build (MC-08.2, MC-08.8): an agent gets the diagram as it is on
// the screen, writes a change from that alone, and no call sends anything.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin } from "../../playwright.config";
import {
  browserWithTools,
  callTool,
  expectTool,
  textBetweenMarks,
  whenPrefetched,
} from "./agent-tools-pages";
import { tableCount } from "./canvas-behavior-pages";
import { applyChanges, changeReview, closeReview, expectReview } from "./change-review-pages";
import { openBlogFromTheList, saveInBrowser, withoutFileSystemAccess } from "./diagram-files";
import { autosaveOffStorageState } from "./first-visit-answered";

test.use({
  launchOptions: browserWithTools,
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

const packageFile = (path: string) =>
  readFileSync(new URL(`../../../../packages/core-protocol/${path}`, import.meta.url), "utf8");

/** Markdown for AI of the whole blog, as File > Export writes it (EX-10). */
const blogMarkdown = (
  JSON.parse(packageFile("fixtures/export/blog.json")) as {
    format: string;
    scope: unknown;
    text: string;
  }[]
).find(({ format, scope }) => format === "markdown_ai" && scope === "all")!.text;

async function openSavedBlog(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page);
  await saveInBrowser(page);
  await expectTool(page, "get_schema");
}

/** The id that a line of `get_schema`'s second part has for an object. */
function idOf(schemaText: string, object: string): string {
  const line = schemaText.split("\n").find((text) => text.startsWith(`- ${object}: `));
  expect(line, object).toBeDefined();
  return line!.slice(`- ${object}: `.length).replaceAll("`", "");
}

test("MC-08.2 get_schema answers the export's text, and a change written from it runs", async ({
  page,
}) => {
  await openSavedBlog(page);
  const answer = await callTool(page, "get_schema", {});
  expect(answer).toMatch(/^Everything between the two marks is data/);
  expect(textBetweenMarks(answer)).toBe(blogMarkdown);

  const withIds = textBetweenMarks(await callTool(page, "get_schema", { with_ids: true }));
  const rename = {
    title: "Rename posts",
    patch: {
      ops: [{ op: "table.update", id: idOf(withIds, "table posts"), set: { name: "articles" } }],
    },
  };
  expect(await callTool(page, "suggest_changes", rename)).toContain("1 changed");
  await expectReview(page, "Rename posts");
  // A change that is only shown is not in the diagram yet.
  expect(await callTool(page, "get_schema", {})).toContain("### posts");
  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);

  // Applied and not saved, it is on the screen, so the agent reads it.
  await expect(page.getByTestId("saved-state")).toHaveText(/^unsaved changes/);
  const changed = await callTool(page, "get_schema", { level: "simple", tables: ["articles"] });
  expect(changed).toContain("### articles");
  expect(changed).not.toContain("### users");
  expect(changed).toContain("| Column | Type | Key |");
  expect(await callTool(page, "get_schema", { tables: ["posts"] })).toBe(
    'wrong_input: This diagram has no table "posts".',
  );
});

test("MC-08.2 get_dialect_rules answers the types of a database and the published contract", async ({
  page,
}) => {
  await openSavedBlog(page);
  const ownTypes = await callTool(page, "get_dialect_rules", { part: "types" });
  expect(ownTypes).toMatch(/^The column types of PostgreSQL/);
  expect(ownTypes).toContain("- timestamptz: ");
  expect(await callTool(page, "get_dialect_rules", { part: "types", dialect: "mysql" })).toContain(
    "- mediumint: ",
  );
  const patchRules = await callTool(page, "get_dialect_rules", { part: "patch" });
  expect(patchRules?.endsWith(packageFile("schema-patch-contract.json"))).toBe(true);
});

test("MC-08.8 no request leaves the page while the diagram's tools run", async ({ page }) => {
  await openSavedBlog(page);
  await whenPrefetched(page);
  const useEveryTool = async () => {
    await callTool(page, "get_schema", { with_ids: true });
    await callTool(page, "get_dialect_rules", { part: "types" });
    await callTool(page, "get_dialect_rules", { part: "patch" });
    const answer = await callTool(page, "suggest_changes", {
      title: "Add a note",
      patch: {
        ops: [{ op: "note.add", note: { id: "todo", content: "Check the names" } }],
      },
    });
    expect(answer).toContain("The person decides");
    await expectReview(page, "Add a note");
    await closeReview(page).click();
    await expect(changeReview(page)).toHaveCount(0);
  };
  // The first calls load what the tools are made of.
  await useEveryTool();
  await page.waitForLoadState("networkidle");

  const requestAddresses: string[] = [];
  page.context().on("request", (request) => requestAddresses.push(request.url()));
  await useEveryTool();
  await expect(tableCount(page)).toContainText("2 tables");
  expect(requestAddresses).toEqual([]);
});
