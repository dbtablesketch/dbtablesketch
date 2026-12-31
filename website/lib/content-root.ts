import { join, resolve } from "node:path";

/**
 * The checkout the site's content is read from (docs/wiki, the changelog, the patch contract):
 * the one `SITE_CONTENT_ROOT` names, such as the worktree of a stable tag (WS-04.1), or without it
 * the one the website is in. The website's code is always this checkout's (07-site.md).
 */
export function contentRoot(websiteFolder: string = process.cwd()): string {
  const namedFolder = process.env.SITE_CONTENT_ROOT ?? "";
  return namedFolder === "" ? join(websiteFolder, "..") : resolve(namedFolder);
}

/** The tag or branch on GitHub that holds the content: `SITE_CONTENT_TAG` beside the setting above. */
export function contentReference(): string {
  return process.env.SITE_CONTENT_TAG || "develop";
}

/** The folder of the user docs in the content's checkout. */
export function wikiFolder(websiteFolder?: string): string {
  return join(contentRoot(websiteFolder), "docs", "wiki");
}
