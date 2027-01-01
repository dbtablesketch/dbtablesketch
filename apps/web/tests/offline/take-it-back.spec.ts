// A release that takes the service worker back (PG-18.8): a browser that has it loses it, and the
// files it kept, at the first start, and the second start comes from the network. Diagrams stay.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { BrowserContext, Page } from "@playwright/test";

import { createEmptyDiagram, saveInBrowser } from "../e2e/diagram-files";
import { appVersions } from "./app-versions";
import { expect, test } from "./offline-app-test";
import {
  cacheNameOf,
  cacheNames,
  offlineAppDiagrams,
  openWithWorker,
  waitForWorker,
} from "./offline-app-steps";
import type { VersionedAppServer } from "./versioned-app-server";

const { listAddress, diagramAddress } = offlineAppDiagrams;
const diagramName = "Shop";

/** The beta's cache on the same origin, and somebody else's: neither is this app's to delete. */
const otherCacheNames = [
  "next-dbtablesketch-app-files /dbtablesketch/next/app/ v1.0.0",
  "someone-else",
];

/** A page of the origin outside the app: no worker answers it, and it sees what the origin keeps. */
async function openPageBesideApp(
  context: BrowserContext,
  appServer: VersionedAppServer,
): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${appServer.origin}/`);
  return page;
}

async function keepOtherCaches(page: Page): Promise<void> {
  await page.evaluate(async (names) => {
    for (const name of names) {
      await (await caches.open(name)).put("/theirs", new Response("theirs"));
    }
  }, otherCacheNames);
}

const workerCount = (page: Page) =>
  page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);

/** The first start brings the worker that removes everything; the browser looks for it by itself. */
async function expectWorkerAndFilesGone(pageBesideApp: Page): Promise<void> {
  await expect(async () => {
    expect(await workerCount(pageBesideApp)).toBe(0);
    expect(await cacheNames(pageBesideApp)).toEqual(otherCacheNames);
  }).toPass({ timeout: 20_000 });
}

/**
 * The second start comes from the network. The browser's own cache is emptied first, which stands for
 * the ten minutes that GitHub Pages lets it keep the page: until then it may still start the old one,
 * which registers the removing worker once more and ends the same way.
 */
async function expectSecondStartFromNetwork(
  context: BrowserContext,
  diagramId: string,
): Promise<void> {
  const page = await context.newPage();
  const devTools = await context.newCDPSession(page);
  await devTools.send("Network.clearBrowserCache");
  await page.addInitScript(() => {
    const counter = globalThis as { registerCount?: number };
    counter.registerCount = 0;
    const register = ServiceWorkerContainer.prototype.register;
    ServiceWorkerContainer.prototype.register = function (...registerArguments) {
      counter.registerCount = (counter.registerCount ?? 0) + 1;
      return register.apply(this, registerArguments);
    };
  });
  const answer = await page.goto(listAddress);
  expect(answer?.status()).toBe(200);
  expect(answer?.fromServiceWorker()).toBe(false);
  await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
  expect(await page.evaluate(() => (globalThis as { registerCount?: number }).registerCount)).toBe(
    0,
  );

  await page.goto(diagramAddress(diagramId));
  await expect(page.getByTestId("editor-title")).toHaveText(diagramName);
}

test("PG-18.8 a build without the worker removes it and its files, and the diagram stays", async ({
  appServer,
  context,
  page,
}) => {
  await openWithWorker(page);
  const diagramId = await createEmptyDiagram(page, { listAddress, diagramName });
  await saveInBrowser(page);
  const pageBesideApp = await openPageBesideApp(context, appServer);
  await keepOtherCaches(pageBesideApp);
  expect(await cacheNames(pageBesideApp)).toEqual(
    [cacheNameOf(appVersions.first), ...otherCacheNames].sort(),
  );
  await page.close();

  appServer.switchTo(appVersions.withoutWorker.buildFolder);
  const firstStart = await context.newPage();
  const answer = await firstStart.goto(listAddress);
  expect(answer?.fromServiceWorker()).toBe(true);
  await expectWorkerAndFilesGone(pageBesideApp);
  await firstStart.close();

  await expectSecondStartFromNetwork(context, diagramId);
  await expectWorkerAndFilesGone(pageBesideApp);
});

test("PG-18.8 a worker that answers every request with an error is taken back too", async ({
  appServer,
  context,
  page,
}, testInfo) => {
  const brokenBuildFolder = testInfo.outputPath("app-with-broken-worker");
  cpSync(appVersions.first.buildFolder, brokenBuildFolder, { recursive: true });
  const workerFile = join(brokenBuildFolder, "service-worker.js");
  const brokenAnswer = `self.addEventListener("fetch", (event) => {
  event.stopImmediatePropagation();
  event.respondWith(new Response("This worker is broken", { status: 500 }));
});
`;
  writeFileSync(workerFile, brokenAnswer + readFileSync(workerFile, "utf8"));
  appServer.switchTo(brokenBuildFolder);

  // The page of the first visit has no worker, so it can still save a diagram.
  const diagramId = await createEmptyDiagram(page, { listAddress, diagramName });
  await saveInBrowser(page);
  await waitForWorker(page);
  const pageBesideApp = await openPageBesideApp(context, appServer);
  await keepOtherCaches(pageBesideApp);
  const brokenStart = await page.goto(listAddress);
  expect(brokenStart?.status()).toBe(500);

  // No code of the app runs in this start: the browser alone asks for the worker again.
  appServer.switchTo(appVersions.withoutWorker.buildFolder);
  await page.goto(listAddress);
  await expectWorkerAndFilesGone(pageBesideApp);
  await page.close();

  await expectSecondStartFromNetwork(context, diagramId);
  await expectWorkerAndFilesGone(pageBesideApp);
});
