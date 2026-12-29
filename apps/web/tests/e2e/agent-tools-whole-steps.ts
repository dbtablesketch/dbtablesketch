// An agent's whole way with the page's tools (MC-08.1), the same on both builds: it opens a schema,
// reads it with ids, suggests a change by those ids, the person applies it, and the agent reads it.
import { expect, type Page } from "@playwright/test";

import {
  callTool,
  expectNoTool,
  expectTool,
  idOf,
  listedToolNames,
  textBetweenMarks,
} from "./agent-tools-pages";
import { applyChanges, changeReview, expectReview } from "./change-review-pages";
import { linkSql } from "./diagram-links-pages";
import { expectTablesInStatusBar } from "./import-dialog-pages";

/** The diagram's tools once it has a table, sorted: no other name may ever be offered (MC-08.3). */
const toolsOfAFilledDiagram = ["get_dialect_rules", "get_schema", "suggest_changes"];

/** Ends in the editor, in a diagram that has the tables of `linkSql` with `posts` as `articles`. */
export async function designWithAnAgent(page: Page, startAddress: string): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(startAddress);
  await expectTool(page, "open_schema");
  expect(await listedToolNames(page)).toEqual(["open_schema"]);
  expect(await callTool(page, "open_schema", { ddl: linkSql })).toContain("2 tables");
  await expectTablesInStatusBar(page, 2);
  await expectNoTool(page, "open_schema");
  await expect.poll(() => listedToolNames(page)).toEqual(toolsOfAFilledDiagram);

  const before = textBetweenMarks(await callTool(page, "get_schema", { with_ids: true }));
  const postsId = idOf(before, "table posts");
  const suggestion = {
    title: "Call posts articles",
    patch: {
      ops: [
        { op: "table.update", id: postsId, set: { name: "articles" } },
        { op: "column.add", table_id: postsId, column: { id: "slug", name: "slug" } },
      ],
    },
  };
  expect(await callTool(page, "suggest_changes", suggestion)).toContain("The person decides");
  await expectReview(page, "Call posts articles");
  expect(await callTool(page, "get_schema", {})).toContain("### posts");

  await applyChanges(page).click();
  await expect(changeReview(page)).toHaveCount(0);
  const after = textBetweenMarks(await callTool(page, "get_schema", { with_ids: true }));
  expect(idOf(after, "table articles")).toBe(postsId);
  expect(after).toContain("slug");
  expect(after).not.toContain("### posts");
}
