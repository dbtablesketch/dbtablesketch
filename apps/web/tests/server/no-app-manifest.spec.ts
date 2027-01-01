// A server's app is not installed (PG-18.1, D33): its diagrams are on the server, so an app that
// starts without it has nothing to open.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  installEntry,
  offerToInstall,
  openHelpMenu,
  searchInPalette,
} from "../e2e/install-app-steps";
import { launchConsumerCount, useLaunchQueue } from "../e2e/launched-files-steps";
import { setUpThroughApi } from "./account-steps";
import { expect, test } from "./server-fixture";

test.use({ serviceWorkers: "allow" });

test("PG-18.1 the server's app has no manifest, no icons for one and no service worker", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
  const workerCount = await page.evaluate(
    async () => (await navigator.serviceWorker.getRegistrations()).length,
  );
  expect(workerCount).toBe(0);
  for (const path of [
    "/manifest.webmanifest",
    "/web-app-icons/icon-512.png",
    "/service-worker.js",
  ]) {
    // A path without a file gets the app's page, as every address of the app does, or none.
    const answer = await request.get(path);
    expect(answer.headers()["content-type"] ?? "", path).not.toMatch(/manifest|image|javascript/);
  }
});

test("PG-18.6 PG-18.7 a server's editor has no Install app, and its start page asks for no launched files", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await withoutFileSystemAccess(page);
  await useLaunchQueue(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  expect(await launchConsumerCount(page)).toBe(0);

  // Nothing of the page or the app takes the browser's offer.
  expect(await offerToInstall(page)).toEqual({ isOwnBarPrevented: false });
  await openHelpMenu(page);
  await expect(page.getByRole("menuitem", { name: "About DBTableSketch" })).toBeVisible();
  await expect(installEntry(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await searchInPalette(page, "Install app");
  await expect(page.getByRole("option", { name: "Install app", exact: true })).toHaveCount(0);
});
