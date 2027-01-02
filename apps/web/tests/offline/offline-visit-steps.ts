// A visit to the app, and the time without a network after it (PG-18.2). The server goes on
// listening but breaks every connection: for the browser that is a network that is gone, while the
// server still knows what was asked of it, which a stopped one could not say.
import { expect, type BrowserContext, type Page } from "@playwright/test";

import { isChromium, isFirefox } from "../e2e/browser-abilities";
import { withoutFileSystemAccess } from "../e2e/diagram-files";
import { isInMemoryUrl } from "../e2e/offline-pages";
import { appBasePath } from "./app-versions";
import { waitForWorker } from "./offline-app-steps";
import type { VersionedAppServer } from "./versioned-app-server";

/** Forgets the files the browser itself keeps, apart from those of the worker, or goes past them. */
export async function emptyBrowserCache(page: Page): Promise<void> {
  if (isChromium(page)) {
    const devTools = await page.context().newCDPSession(page);
    await devTools.send("Network.clearBrowserCache");
  } else if (isFirefox(page)) {
    // Playwright turns the browser's cache off for a page whose requests it is asked to see.
    await page.route("**/*", (route) => route.continue());
  }
}

/** Asked for at every start: whether there is a new version is nothing the worker can know. */
const serviceWorkerPath = `${appBasePath}/service-worker.js`;

/** Edge shows a download in a page of its own, and Playwright reports what that page loads. */
const isOfBrowserItself = (address: string) => new URL(address).protocol === "edge:";

/** What the browser asked for while there was no network; both lists go on growing. */
export type TimeOffline = {
  /** Paths asked of the site, but for the look for a new version. */
  askedOfSite: () => string[];
  /** Whole addresses on any other host, but for the pages of the browser itself. */
  askedElsewhere: string[];
};

/**
 * Ends a visit once the app is idle and its worker has every file: the tab is closed and the network
 * gone. Chromium's own cache is emptied too, or it could answer for a file the worker lacks; the other
 * browsers let no test do that.
 */
export async function endVisitAndGoOffline(
  page: Page,
  appServer: VersionedAppServer,
): Promise<TimeOffline> {
  const context = page.context();
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  await waitForWorker(page);
  await emptyBrowserCache(page);
  await page.close();

  appServer.failFile(/^/, "broken connection");
  const answeredBefore = appServer.requests.length;
  const askedElsewhere: string[] = [];
  context.on("request", (request) => {
    const address = request.url();
    if (
      !isInMemoryUrl(address) &&
      !isOfBrowserItself(address) &&
      new URL(address).origin !== appServer.origin
    ) {
      askedElsewhere.push(address);
    }
  });
  return {
    askedOfSite: () =>
      appServer.requests
        .slice(answeredBefore)
        .map(({ path }) => path)
        .filter((path) => path !== serviceWorkerPath),
    askedElsewhere,
  };
}

/** Opens an address of the app in a new tab, which only the worker can answer. */
export async function openTabOffline(context: BrowserContext, address: string): Promise<Page> {
  const page = await context.newPage();
  await withoutFileSystemAccess(page);
  const answer = await page.goto(address);
  expect(answer?.fromServiceWorker()).toBe(true);
  return page;
}

/** Nothing was missing: the site was asked for no file, and nobody else for anything. */
export function expectNothingAsked({ askedOfSite, askedElsewhere }: TimeOffline): void {
  expect(askedOfSite()).toEqual([]);
  expect(askedElsewhere).toEqual([]);
}
