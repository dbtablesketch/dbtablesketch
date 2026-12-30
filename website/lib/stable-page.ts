// Where the beta's banner leads (WS-04.1): the stable site's page at the same address. The stable
// site is at the root, which the beta's base path ends one folder below.

/** The pages both versions always have beside their docs; `/download/` needs a release in both. */
const sharedPages = ["/", "/changelog/", "/download/"];

/** The stable page for a page of the beta, or the stable site's first page when it has none. */
export function stablePageAddress(
  betaBasePath: string,
  pagePath: string,
  stableDocsPages: readonly string[],
): string {
  const stableBasePath = betaBasePath.replace(/\/next$/, "");
  const page = pagePath.endsWith("/") ? pagePath : `${pagePath}/`;
  const isInStable = sharedPages.includes(page) || stableDocsPages.includes(page);
  return `${stableBasePath}${isInStable ? page : "/"}`;
}
