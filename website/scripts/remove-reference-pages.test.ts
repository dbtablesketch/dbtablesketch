import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { removeReferencePagesWithoutFile } from "./remove-reference-pages";

const createdFolders: string[] = [];

afterEach(() => {
  for (const folder of createdFolders.splice(0)) {
    rmSync(folder, { recursive: true, force: true });
  }
});

/** A built site with both pages, and the search index beside the page of the API. */
function builtSite(): string {
  const siteFolder = mkdtempSync(join(tmpdir(), "remove-reference-pages-"));
  createdFolders.push(siteFolder);
  for (const pageFolder of ["api", "mcp"]) {
    mkdirSync(join(siteFolder, pageFolder));
    writeFileSync(join(siteFolder, pageFolder, "index.html"), "<h1>Reference</h1>");
    writeFileSync(join(siteFolder, pageFolder, "__next._full.txt"), "Reference");
  }
  writeFileSync(join(siteFolder, "api", "search"), "{}");
  return siteFolder;
}

test("WS-08.3 without a file the site has neither page and keeps its search index", () => {
  const siteFolder = builtSite();
  const referenceTexts = { version: "0.1.0-beta.1", openApiText: null, mcpToolsText: null };
  expect(removeReferencePagesWithoutFile({ siteFolder, referenceTexts })).toEqual([
    "/api/",
    "/mcp/",
  ]);
  expect(readdirSync(join(siteFolder, "api"))).toEqual(["search"]);
  expect(existsSync(join(siteFolder, "mcp"))).toBe(false);
});

test("WS-08.3 each page depends on its own file", () => {
  const siteWithApi = builtSite();
  const apiAlone = { version: "0.1.0-beta.1", openApiText: "{}", mcpToolsText: null };
  expect(
    removeReferencePagesWithoutFile({ siteFolder: siteWithApi, referenceTexts: apiAlone }),
  ).toEqual(["/mcp/"]);
  expect(existsSync(join(siteWithApi, "api", "index.html"))).toBe(true);

  const siteWithTools = builtSite();
  const toolsAlone = { version: "0.1.0-beta.1", openApiText: null, mcpToolsText: "{}" };
  expect(
    removeReferencePagesWithoutFile({ siteFolder: siteWithTools, referenceTexts: toolsAlone }),
  ).toEqual(["/api/"]);
  expect(existsSync(join(siteWithTools, "mcp", "index.html"))).toBe(true);

  const siteWithBoth = builtSite();
  const both = { version: "0.1.0-beta.1", openApiText: "{}", mcpToolsText: "{}" };
  expect(
    removeReferencePagesWithoutFile({ siteFolder: siteWithBoth, referenceTexts: both }),
  ).toEqual([]);
});
