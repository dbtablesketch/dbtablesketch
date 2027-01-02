// The page's tools in a browser that has the new names and the old ones (MC-08.1), as Chrome can from
// 162 to 166: a tool is there once. The old names are the browser's own here, which takes a start
// argument, and that is for a whole spec file.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { browserWithTools, hasBrowserTools, listedToolNames } from "./agent-tools-pages";
import { linkSql } from "./diagram-links-pages";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import { callNewTool, expectNewTools, giveNewToolNames } from "./new-tool-names";

test.use({ launchOptions: browserWithTools, viewport: { width: 1600, height: 1000 } });

test("MC-08.1 a browser with both names is offered the tools under the new ones alone", async ({
  page,
}) => {
  await giveNewToolNames(page);
  await page.goto(`${basePath}/`);
  await expectNewTools(page, ["open_schema"]);
  expect(await hasBrowserTools(page)).toBe(true);
  expect(await listedToolNames(page)).toEqual([]);

  await callNewTool(page, "open_schema", { ddl: linkSql });
  await expectTablesInStatusBar(page, 2);
  await expectNewTools(page, ["get_dialect_rules", "get_schema", "suggest_changes"]);
  expect(await listedToolNames(page)).toEqual([]);
});
