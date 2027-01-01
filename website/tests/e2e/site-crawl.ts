// The WS-10.1 link check, shared by the main build (site.spec.ts) and the `with-release` fixture
// build (download-page.spec.ts, WS-07.8): every page answers under the base path and every
// internal link resolves. Links to other origins (GitHub's release assets among them) are left out.
import { join } from "node:path";

import { type APIRequestContext, expect, type Page, test } from "@playwright/test";

import { docsPageOrder } from "../../lib/docs/docs-page-order";
import { siteOrigin } from "../../lib/site-address";
import { basePath } from "../../playwright.config";

/**
 * For a test that opens every page of the site: about 70 pages took 23 to 36 seconds on CI
 * (2027-01-02), and each new page adds to it.
 */
export const everyPageTimeoutMilliseconds = 120_000;
/** For one page of such a test, so that a page that hangs is named and does not use up the rest. */
export const onePageTimeoutMilliseconds = 20_000;

const wikiFolder = join(import.meta.dirname, "..", "..", "..", "docs", "wiki");

/**
 * The pages every crawl starts from: the landing page, every docs page of this checkout, the
 * changelog, llms. `siteBasePath` is where the version built from this checkout is.
 */
export function siteStartPaths(siteBasePath = basePath): string[] {
  return [
    `${siteBasePath}/`,
    ...docsPageOrder(wikiFolder).map((docsPath) => `${siteBasePath}${docsPath}`),
    `${siteBasePath}/changelog/`,
    `${siteBasePath}/llms.txt`,
    `${siteBasePath}/llms-full.txt`,
  ];
}

/**
 * The paths a text for AI agents links on this site. Its addresses are whole (#1586), and the site
 * under test answers them at another origin.
 */
export function linkedSitePaths(text: string): string[] {
  return [...text.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)]
    .map(([, address = ""]) => new URL(address))
    .filter(({ origin }) => origin === siteOrigin)
    .map(({ pathname }) => pathname);
}

/** Whether a path is in the site's version at `siteBasePath`: /next/ is no part of the root's. */
function isInVersion(path: string, siteBasePath: string): boolean {
  return (
    path.startsWith(`${siteBasePath}/`) &&
    (siteBasePath !== basePath || !path.startsWith(`${basePath}/next/`))
  );
}

/**
 * Visits every page reachable from `startPaths` and checks each answers 200 and has an h1. The
 * app's pages are requested but not crawled; a build without the app (`hasApp: false`, the fixture
 * builds) skips them. A site with two versions (WS-04) is crawled one version at a time: a link to
 * the other one has to answer and is not followed. `checkPage` looks at each page while it is open.
 * Returns every path visited in the version.
 */
export async function crawlSite(
  page: Page,
  request: APIRequestContext,
  {
    startPaths,
    hasApp,
    siteBasePath = basePath,
    checkPage,
  }: {
    startPaths: string[];
    hasApp: boolean;
    siteBasePath?: string;
    checkPage?: (page: Page, path: string) => Promise<void>;
  },
): Promise<Set<string>> {
  test.setTimeout(everyPageTimeoutMilliseconds);
  const visited = new Set<string>();
  const answeredInOtherVersion = new Set<string>();
  const queue = [...startPaths];
  while (queue.length > 0) {
    const path = queue.shift() ?? "";
    if (visited.has(path)) {
      continue;
    }
    if (!isInVersion(path, siteBasePath)) {
      if (!answeredInOtherVersion.has(path)) {
        answeredInOtherVersion.add(path);
        const status = (await request.get(path)).status();
        expect(status, `${path} of the other version answered ${status}`).toBe(200);
      }
      continue;
    }
    const isAppPath = path.startsWith(`${siteBasePath}/app/`);
    if (isAppPath && !hasApp) {
      continue;
    }
    visited.add(path);
    const response = await request.get(path);
    expect(response.status(), `${path} answered ${response.status()}`).toBe(200);
    if (isAppPath) {
      continue;
    }
    if (path.endsWith(".json")) {
      continue;
    }
    // The landing page links its screenshots in full size: pictures, not pages with an h1.
    if (path.endsWith(".webp")) {
      expect(response.headers()["content-type"], `${path} is no picture`).toBe("image/webp");
      continue;
    }
    // The examples link their diagrams in full size.
    if (path.endsWith(".svg")) {
      expect(response.headers()["content-type"], `${path} is no picture`).toContain(
        "image/svg+xml",
      );
      continue;
    }
    if (path.endsWith(".txt") || path.endsWith(".md")) {
      const linkedPaths = linkedSitePaths(await response.text());
      queue.push(...linkedPaths.filter((linkedPath) => linkedPath.startsWith(`${basePath}/`)));
      continue;
    }
    await page.goto(path, { timeout: onePageTimeoutMilliseconds });
    await expect(
      page.getByRole("heading", { level: 1 }).first(),
      `${path} has no h1`,
    ).toBeVisible();
    await checkPage?.(page, path);
    const hrefs = await page
      .locator("a[href]")
      .evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
    for (const href of hrefs) {
      const url = new URL(href);
      if (url.origin === new URL(page.url()).origin && url.pathname.startsWith(`${basePath}/`)) {
        queue.push(url.pathname);
      }
    }
  }
  return visited;
}

/** Fails unless every docs page of this checkout was visited. */
export function expectEveryDocsPageVisited(visited: Set<string>, siteBasePath = basePath): void {
  for (const docsPath of docsPageOrder(wikiFolder)) {
    expect(visited.has(`${siteBasePath}${docsPath}`), `${docsPath} was not visited`).toBe(true);
  }
}
