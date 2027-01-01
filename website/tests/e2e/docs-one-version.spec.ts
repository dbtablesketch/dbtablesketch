// The docs while there is no stable release (WS-04.3). Runs on the fixture builds of one version,
// since the site itself has two from the first stable tag on.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

test("WS-04.3 without a stable release the docs have no switch between versions @without-release", async ({
  page,
}) => {
  await page.goto(`${basePath}/docs/editor/canvas/`);
  const sidebar = page.locator("#nd-sidebar");
  await expect(sidebar.getByRole("link", { name: "Getting started" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Version of the docs" })).toHaveCount(0);
  await expect(page.locator(`a[href*="${basePath}/next/"]`)).toHaveCount(0);
});
