// Where the beta's banner leads (WS-04.1): the stable site's page at the same address. The stable
// site is at the root, which the beta's base path ends one folder below.

/** The pages both versions always have beside their docs; `/download/` needs a release in both. */
const sharedPages = ["/", "/changelog/", "/download/", "/privacy/", "/sponsor/"];

/** Where the stable site is, from the beta's base path. */
export function stableBasePathOf(betaBasePath: string): string {
  return betaBasePath.replace(/\/next$/, "");
}

/** The site's addresses end with a slash, which the router's may lack. */
export function withSlashAtEnd(pagePath: string): string {
  return pagePath.endsWith("/") ? pagePath : `${pagePath}/`;
}

/** The stable page for a page of the beta, or the stable site's first page when it has none. */
export function stablePageAddress(
  betaBasePath: string,
  pagePath: string,
  stableDocsPages: readonly string[],
): string {
  const page = withSlashAtEnd(pagePath);
  const isInStable = sharedPages.includes(page) || stableDocsPages.includes(page);
  return `${stableBasePathOf(betaBasePath)}${isInStable ? page : "/"}`;
}
