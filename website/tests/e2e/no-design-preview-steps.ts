// What an app without the design preview shows at its addresses (DR-08.6), for the site's app and for
// each of the two once there is a stable release. That one may be older than this checkout, so nothing
// here depends on a text of the app.
import { expect, type Page } from "@playwright/test";

/** `appPath` is where the app is served, without a trailing slash: "/dbtablesketch/app". */
export async function expectNoDesignPreview(page: Page, appPath: string): Promise<void> {
  // The samples' ids are ids that this browser has no diagram for: the app says so, and opens no editor.
  for (const sampleId of ["online-shop", "blog"]) {
    await page.goto(`${appPath}/d/${sampleId}`);
    await expect(page.getByTestId("editor-problem")).toBeVisible();
    await expect(page.getByTestId("editor-title")).toHaveCount(0);
  }
  await page.goto(`${appPath}/design-preview/places`);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
}
