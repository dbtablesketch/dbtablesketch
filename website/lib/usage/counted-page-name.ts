import { docsPageName, type PageName, pageNames } from "@dbtablesketch/usage-analytics";

import { withSlashAtEnd } from "../stable-page";

/**
 * The name a page of the website is counted under (WS-11.4), from its path below the base path. A
 * path the site does not have may be anybody's words, so it counts as "page not found".
 */
export function countedPageName(pagePath: string, docsPaths: readonly string[]): PageName {
  const path = withSlashAtEnd(pagePath);
  const docsPath = docsPaths.find((candidate) => path === `/docs/${candidate}/`);
  if (docsPath !== undefined) {
    return docsPageName(docsPath);
  }
  const names = Object.keys(pageNames) as (keyof typeof pageNames)[];
  // The app's pages are in the list too, and the website never shows one.
  const name = names.find((candidate) => pageNames[candidate] === path);
  return name === undefined || path.startsWith("/app/") ? "page not found" : name;
}
