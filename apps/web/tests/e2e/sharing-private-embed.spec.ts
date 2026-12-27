// Share > Embed of a private diagram in the design preview (SH-05.1). The server build has the same
// dialog in tests/server/sharing-private-embed.spec.ts.
import { expect, test } from "@playwright/test";

import { basePath } from "../../playwright.config";
import { checkSnippetIsCopied, openPrivateEmbedDialog, privateEmbedDialog } from "./embed-pages";
import { allowClipboard, expectNoAxeViolations, shareButton } from "./manage-access-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

test("SH-05.1 the preview's private diagram has an Embed dialog, which copies its HTML", async ({
  page,
}) => {
  await allowClipboard(page);
  await page.goto(`${basePath}/d/online-shop?show=sharing`);
  await openPrivateEmbedDialog(page);
  const embedAddress = new URL(`${basePath}/embed/d/online-shop`, page.url()).href;
  await checkSnippetIsCopied(
    page,
    `<iframe src="${embedAddress}" title="Online shop" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`,
    privateEmbedDialog(page),
  );
  await page.keyboard.press("Escape");
  await expect(privateEmbedDialog(page)).toHaveCount(0);
  await expect(shareButton(page)).toBeFocused();
});

test("SH-05.1 the private Embed dialog fits a phone, and axe finds nothing on it", async ({
  page,
}) => {
  await page.goto(`${basePath}/d/online-shop?show=sharing`);
  await openPrivateEmbedDialog(page);
  await expectNoAxeViolations(page, "the private Embed dialog");
  await page.setViewportSize({ width: 360, height: 700 });
  const dialog = privateEmbedDialog(page);
  const box = await dialog.boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
  const overflow = await dialog.evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
