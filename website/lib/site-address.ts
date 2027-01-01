import { basePath } from "./base-path";

/**
 * The domain the site is found at (#1567). The app's page has it too, for its tags of shared links
 * (apps/web/src/lib/page-sharing-tags.ts), and a test there compares the two. Search engines,
 * link previews, the sitemap and the files for AI agents all build their addresses from it. The
 * path below it comes from the Website workflow (`basePath`), and is empty on a domain of its own.
 */
export const siteOrigin = "https://dbtablesketch.com";

/** Where the site is, without a slash at its end, for what is read away from it. */
export const siteAddress = `${siteOrigin}${basePath}`;

/** The one address of a page, from its path on the site: `/download/`. */
export function pageAddress(path: string): string {
  return `${siteAddress}${path.endsWith("/") ? path : `${path}/`}`;
}
