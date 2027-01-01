// A server's app is not installed (PG-18.1, D33): its diagrams are on the server, so an app that
// starts without it has nothing to open.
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
