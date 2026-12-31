// Where the docs' switch between the stable release and the beta leads (WS-04.3).
import type { SiteChannel } from "./site-channel";
import { stableBasePathOf, withSlashAtEnd } from "./stable-page";

/**
 * The same docs page in the site's other version, or that version's first docs page when it has no
 * such page. `ownBasePath` and `ownChannel` are those of the version the reader is in, `heading`
 * the `#` part of the address, which goes with the page.
 */
export function docsPageInOtherVersion(
  ownBasePath: string,
  ownChannel: SiteChannel,
  pagePath: string,
  otherDocsPages: readonly string[],
  heading = "",
): string {
  const otherBasePath =
    ownChannel === "beta" ? stableBasePathOf(ownBasePath) : `${ownBasePath}/next`;
  const page = withSlashAtEnd(pagePath);
  return `${otherBasePath}${otherDocsPages.includes(page) ? `${page}${heading}` : "/docs/"}`;
}
