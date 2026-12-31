// The part of the tested site that is built from this checkout. That is the whole site until there
// is a stable release, and /next/ from then on, while the root is built from the release's tag
// (WS-04). A test that compares the site with this checkout's docs, contract or app takes
// `checkoutPath` for the base path, so it holds before and after the first stable release and is
// never about what an older tag has.
import { type APIRequestContext, test as playwrightTest } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { betaBasePath } from "./versioned-site-pages";

/**
 * Whether the site has a stable release at the root and the beta at /next/: the docs at the root
 * then have the switch between the two. Asked of the site and not of the git tags, since a deployed
 * site may be older than the newest tag.
 */
export async function hasTwoVersions(request: APIRequestContext): Promise<boolean> {
  const docsPage = await (await request.get(`${basePath}/docs/`)).text();
  return docsPage.includes('aria-label="Version of the docs"');
}

export const test = playwrightTest.extend<{ checkoutPath: string }>({
  checkoutPath: async ({ request }, use) => {
    await use((await hasTwoVersions(request)) ? betaBasePath : basePath);
  },
});
