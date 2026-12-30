// WS-08.3: a release without the descriptions of the API and the tools has no page of either. Runs
// on the fixture builds `with-release` and `without-release`, which have neither file.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { placesThatLink } from "./reference-links";

for (const path of ["/api/", "/mcp/"]) {
  test(`WS-08.3 there is no ${path} without its file`, async ({ request }) => {
    expect((await request.get(`${basePath}${path}`)).status()).toBe(404);
  });

  test(`WS-08.3 nothing on the site links ${path} without its file`, async ({ request }) => {
    expect(await placesThatLink(request, path)).toEqual([]);
  });
}

test("WS-08.3 AL-02.2 the files for agents have no word on the API or MCP without the pages", async ({
  request,
}) => {
  expect(await (await request.get(`${basePath}/agents.md`)).text()).not.toMatch(/\b(api|mcp)\b/i);
  expect(await (await request.get(`${basePath}/llms.txt`)).text()).not.toMatch(/REST API|\bMCP\b/);
});

test("WS-08.3 the docs keep their search index, which is beside the page of the API", async ({
  request,
}) => {
  expect((await request.get(`${basePath}/api/search`)).status()).toBe(200);
});
