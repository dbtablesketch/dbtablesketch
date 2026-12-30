// WS-08.3 and WS-08.6 on the fixture build `with-one-reference`: a release with the tools alone, the
// first of them with HTML and Markdown in its description (scripts/build-fixture-sites.ts).
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { htmlInDescription } from "../../scripts/fixtures/html-in-description";

test("WS-08.3 the tools have their page while the API has none", async ({ request }) => {
  expect((await request.get(`${basePath}/mcp/`)).status()).toBe(200);
  expect((await request.get(`${basePath}/api/`)).status()).toBe(404);
  expect((await request.get(`${basePath}/api/search`)).status()).toBe(200);
});

test("WS-08.6 HTML in a description is text and makes no element", async ({ page }) => {
  await page.goto(`${basePath}/mcp/`);
  const firstTool = page.getByTestId("tool").first();
  await expect(firstTool).toContainText(htmlInDescription);
  await expect(firstTool.locator("img, b, a")).toHaveCount(0);
  await expect(page.locator("#from-description")).toHaveCount(0);
  await expect(page).not.toHaveTitle("changed");
});
