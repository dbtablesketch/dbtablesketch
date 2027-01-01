// The website is no app to install (PG-18.1): only the app under /app/ has a manifest.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

test.use({ serviceWorkers: "allow" });

test("PG-18.1 the website has no manifest and registers no service worker", async ({ page }) => {
  for (const path of ["/", "/docs/"]) {
    await page.goto(`${basePath}${path}`, { waitUntil: "load" });
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
    const workerCount = await page.evaluate(
      async () => (await navigator.serviceWorker.getRegistrations()).length,
    );
    expect(workerCount, path).toBe(0);
  }
});
