// The design preview, which the builds that CI tests have and no published one (DR-08.6). The server
// files that platforms-server.yml tests are built as they are published, so a test of the preview
// has nothing to open there. It runs on every pull request, on Linux (ci.yml, server-e2e).
import { type Page, test } from "@playwright/test";

/** Opens the preview's online shop, `search` being such as `?show=threads`, or skips the test. */
export async function openDesignPreview(page: Page, search = ""): Promise<void> {
  test.skip(
    process.env.E2E_SERVER_IS_PUBLISHED === "true",
    "a published server has no design preview (DR-08.6)",
  );
  await page.goto(`/draw/d/online-shop${search}`);
}
