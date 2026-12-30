// WS-08.3 and WS-08.6 on the fixture build `with-one-reference`: a release with the tools alone, the
// first of them with HTML and Markdown in its description (scripts/build-fixture-sites.ts).
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { htmlInDescription } from "../../scripts/fixtures/html-in-description";
import { placesThatCanLink, placesThatLink } from "./reference-links";

test("WS-08.3 the tools have their page while the API has none", async ({ request }) => {
  expect((await request.get(`${basePath}/mcp/`)).status()).toBe(200);
  expect((await request.get(`${basePath}/api/`)).status()).toBe(404);
  expect((await request.get(`${basePath}/api/search`)).status()).toBe(200);
});

test("WS-08.3 AL-02.2 the site links the page of the tools and has no word on the other", async ({
  request,
}) => {
  expect(await placesThatLink(request, "/mcp/")).toEqual(placesThatCanLink());
  expect(await placesThatLink(request, "/api/")).toEqual([]);
  const agentsText = await (await request.get(`${basePath}/agents.md`)).text();
  expect(agentsText).toContain("## The MCP server");
  expect(agentsText).not.toMatch(/\bapi\b/i);
  expect(await (await request.get(`${basePath}/llms.txt`)).text()).not.toContain("REST API");
});

test("WS-08.6 HTML in a description is text and makes no element", async ({ page }) => {
  await page.goto(`${basePath}/mcp/`);
  const firstTool = page.getByTestId("tool").first();
  await expect(firstTool).toContainText(htmlInDescription);
  await expect(firstTool.locator("img, b")).toHaveCount(0);
  // The one link is the heading's own.
  await expect(firstTool.locator("a")).toHaveCount(1);
  await expect(firstTool.locator("h3 a")).toHaveCount(1);
  await expect(page.locator("#from-description")).toHaveCount(0);
  await expect(page).not.toHaveTitle("changed");
});
