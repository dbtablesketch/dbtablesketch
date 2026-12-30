// WS-08.3: a release without the descriptions of the API and the tools has no page of either. Runs
// on the fixture builds `with-release` and `without-release`, which have neither file.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";

for (const path of ["/api/", "/mcp/"]) {
  test(`WS-08.3 there is no ${path} without its file`, async ({ request }) => {
    expect((await request.get(`${basePath}${path}`)).status()).toBe(404);
  });
}

test("WS-08.3 the docs keep their search index, which is beside the page of the API", async ({
  request,
}) => {
  expect((await request.get(`${basePath}/api/search`)).status()).toBe(200);
});
