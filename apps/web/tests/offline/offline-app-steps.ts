// What the tests of the installed app share: the worker of a page, and the caches it fills.
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

import type { Page } from "@playwright/test";

import { appBasePath } from "./app-versions";

/** Waits until the app's worker has kept every file and runs: from then on the app starts offline. */
export async function waitForWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/** Every cache of the origin with the paths it has, sorted. */
export function pathsByCache(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(async () => {
    const entries = await Promise.all(
      (await caches.keys()).map(async (cacheName) => {
        const requests = await (await caches.open(cacheName)).keys();
        return [cacheName, requests.map(({ url }) => url).sort()] as const;
      }),
    );
    return Object.fromEntries(entries);
  });
}

/** The address of every file of a build but its worker, sorted; the page has the app's address. */
export function addressesOfBuild(buildFolder: string, origin: string): string[] {
  return readdirSync(buildFolder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(buildFolder, join(entry.parentPath, entry.name)))
    .map((filePath) => filePath.split(sep).join("/"))
    .filter((filePath) => filePath !== "service-worker.js")
    .map((filePath) => (filePath === "index.html" ? "" : filePath))
    .map((filePath) => new URL(`${appBasePath}/${filePath}`, origin).href)
    .sort();
}
