// Runs after `next build`: takes away the exported `/api/` and `/mcp/` whose file the shown release
// does not carry, so the site has no such page and its address answers the 404 (WS-08.3). The static
// export cannot leave a page out by itself (see `remove-download-page.ts`).
//
//     bun scripts/remove-reference-pages.ts
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { loadReferenceTexts, type ReferenceTexts } from "../lib/reference/load-reference-files";

/** The search index of the docs, a file in the page's folder that is not the page's. */
const searchIndexFileName = "search";

/** Removes the pages without a file from the built site; returns their addresses. */
export function removeReferencePagesWithoutFile({
  siteFolder,
  referenceTexts,
}: {
  siteFolder: string;
  referenceTexts: ReferenceTexts;
}): string[] {
  const removedPages: string[] = [];
  if (referenceTexts.openApiText === null) {
    const apiFolder = join(siteFolder, "api");
    for (const fileName of existsSync(apiFolder) ? readdirSync(apiFolder) : []) {
      if (fileName !== searchIndexFileName) {
        rmSync(join(apiFolder, fileName), { recursive: true });
      }
    }
    removedPages.push("/api/");
  }
  if (referenceTexts.mcpToolsText === null) {
    rmSync(join(siteFolder, "mcp"), { recursive: true, force: true });
    removedPages.push("/mcp/");
  }
  return removedPages;
}

if (import.meta.main) {
  const removedPages = removeReferencePagesWithoutFile({
    siteFolder: join(import.meta.dir, "..", "out"),
    referenceTexts: loadReferenceTexts(join(import.meta.dir, "..")),
  });
  console.log(
    removedPages.length === 0
      ? "The release has both descriptions; kept /api/ and /mcp/."
      : `The release has no description for ${removedPages.join(" and ")}; removed what was built.`,
  );
}
