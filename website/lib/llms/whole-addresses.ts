// The links of a docs page as somebody reads them who has the text alone (#1586): docs/wiki/ links
// its pages by file (`../getting-started.md`), which leads nowhere in `/llms-full.txt`.
import { posix } from "node:path";

import { repositoryUrl } from "../community-links";
import { contentReference } from "../content-root";
import { docsUrlPath } from "../docs/docs-page-order";

const wikiFolder = "docs/wiki";

/** A whole address, `mailto:` among them, which stays as it is. */
const wholeAddress = /^[a-z][a-z0-9+.-]*:/i;

/** The address of a link's target as the docs page on the site has it (components/mdx.tsx). */
function addressOf(target: string, pageFile: string, siteAddress: string): string {
  if (wholeAddress.test(target)) {
    return target;
  }
  if (target.startsWith("/")) {
    return `${siteAddress}${target}`;
  }
  const [linkedFile = "", ...headings] = target.split("#");
  const heading = headings.length === 0 ? "" : `#${headings.join("#")}`;
  const repositoryFile =
    linkedFile === ""
      ? posix.join(wikiFolder, pageFile)
      : posix.join(wikiFolder, posix.dirname(pageFile), linkedFile);
  if (repositoryFile === "CHANGELOG.md") {
    return `${siteAddress}/changelog/${heading}`;
  }
  const docsPage = /^docs\/wiki\/(.+)\.mdx?$/.exec(repositoryFile)?.[1];
  return docsPage === undefined
    ? `${repositoryUrl}/blob/${contentReference()}/${repositoryFile}${heading}`
    : `${siteAddress}${docsUrlPath(docsPage.split("/"))}${heading}`;
}

/**
 * The Markdown of the docs page `pageFile` (`editor/import.md`) with a whole address in every link.
 * Code blocks stay as they are.
 */
export function withWholeAddresses(
  markdown: string,
  pageFile: string,
  siteAddress: string,
): string {
  // Each code block is a match of its own, so nothing inside one is taken for a link.
  return markdown.replace(
    /^([ \t]*)(`{3,}|~{3,})[\s\S]*?^[ \t]*\2[ \t]*$|\]\(([^)\s]+)\)/gm,
    (match: string, _indent: unknown, _fence: unknown, target: string | undefined) =>
      target === undefined ? match : `](${addressOf(target, pageFile, siteAddress)})`,
  );
}
