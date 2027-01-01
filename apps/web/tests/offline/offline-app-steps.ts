// What the tests of the installed app share: the worker of a page, the caches it fills, the version
// that a page runs and the message about a new one.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { expect, type Locator, type Page } from "@playwright/test";

import type { BrowserDiagrams } from "../e2e/browser-diagrams";
import { browserDatabaseName } from "../../src/lib/storage/browser-database.ts";
import { appBasePath, appVersions } from "./app-versions";

/** Where the steps of the other end-to-end tests find the diagrams in these builds. */
export const offlineAppDiagrams: BrowserDiagrams = {
  listAddress: `${appBasePath}/`,
  diagramAddress: (diagramId) => `${appBasePath}/d/${diagramId}`,
  databaseName: browserDatabaseName,
};

/** The name of the cache that has this version's files. */
export const cacheNameOf = ({ commit }: { commit: string }) =>
  `dbtablesketch-app-files ${appBasePath}/ ${commit}`;

/** Waits until the app's worker has kept every file and runs: from then on the app starts offline. */
export async function waitForWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/** Opens the app so that its worker answers the page: the first page of a first visit has none. */
export async function openWithWorker(page: Page): Promise<void> {
  await page.goto(offlineAppDiagrams.listAddress);
  await waitForWorker(page);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** The message that a new version is ready; loading that whole version first takes a while. */
export const newVersionMessage = (page: Page): Locator =>
  page.locator("[data-sonner-toast]").filter({ hasText: "A new version is ready." });

export async function expectNewVersionOffered(page: Page): Promise<void> {
  await expect(newVersionMessage(page)).toBeVisible({ timeout: 20_000 });
}

/** Clicks Reload in the message and waits until the page runs the second version. */
export async function reloadToSecondVersion(page: Page): Promise<void> {
  await newVersionMessage(page).getByRole("button", { name: "Reload" }).click();
  await expect(async () => expect(await versionRunBy(page)).toBe("second")).toPass({
    timeout: 20_000,
  });
}

/** Which version's scripts the page's own HTML names. */
export async function versionRunBy(page: Page): Promise<"first" | "second" | null> {
  const pageHtml = await page.content();
  const runs = ({ buildFolder }: { buildFolder: string }) => {
    const builtPage = readFileSync(join(buildFolder, "index.html"), "utf8");
    const scripts = builtPage.match(/_app\/immutable\/entry\/[\w.-]+\.js/g) ?? [];
    return scripts.length > 0 && scripts.every((script) => pageHtml.includes(script));
  };
  const [isFirst, isSecond] = [runs(appVersions.first), runs(appVersions.second)];
  if (isFirst === isSecond) {
    return null;
  }
  return isFirst ? "first" : "second";
}

/** The names of the origin's caches. Unlike `pathsByCache` it opens none, which would make one anew. */
export function cacheNames(page: Page): Promise<string[]> {
  return page.evaluate(async () => (await caches.keys()).sort());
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
