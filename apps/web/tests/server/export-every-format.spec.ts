// Every format downloads on the server build too: `export.wasm` is served by the real binary.
import { downloadFormats, formatParts } from "../e2e/export-every-format-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { test } from "./server-fixture";

for (const { labels, formats } of formatParts()) {
  test(`EX-11.2 a diagram on the server downloads as ${labels}`, async ({ page }) => {
    await openOnlineShopFromServer(page);
    await downloadFormats(page, formats);
  });
}
