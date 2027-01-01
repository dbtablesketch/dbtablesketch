// The text a search page has beside its example (#1586): the prompt for a chat and the migration,
// each to read and to copy. The long prompt scrolls.
import { expect } from "@playwright/test";

import { searchPages } from "../../lib/search-pages/search-pages";
import { test } from "./checkout-site";

for (const { path, exampleText } of searchPages) {
  if (exampleText === undefined) {
    continue;
  }
  const { id, title, copyLabel, text, format } = exampleText;

  test(`${path} copies the text it shows`, async ({ checkoutPath, context, page }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto(`${checkoutPath}${path}`);
    const section = page.locator(`#${id}`);
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(title);
    await section.getByRole("button", { name: copyLabel }).click();
    await expect(section.getByText("Copied", { exact: true })).toBeVisible();

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    const shown = await section.locator("[data-example-text] code").textContent();
    expect(shown?.trimEnd()).toBe(copied.trimEnd());
    if (format === "php") {
      expect(copied).toBe(text);
    } else {
      // The prompt names the address of the app, which this test's own build does not know.
      expect(copied).toContain("WHAT I NEED\n");
      expect(copied.split("\n").at(-1)).toBe(text.split("\n").at(-1));
      expect(copied).toContain(`${checkoutPath}/app/?driver=`);
    }
  });

  if (format !== "plain") {
    continue;
  }

  test(`${path} scrolls its text with the keyboard`, async ({ checkoutPath, page }) => {
    await page.goto(`${checkoutPath}${path}`);
    const region = page.locator("[data-example-text]");
    await region.focus();
    await page.keyboard.press("PageDown");
    await expect.poll(() => region.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  });
}

test("the landing page's sections lead to the page about their subject", async ({
  checkoutPath,
  page,
}) => {
  await page.goto(`${checkoutPath}/`);
  const main = page.locator("main, #nd-home-layout").first();
  for (const { path } of searchPages.filter(({ id }) => id !== "laravel-migration-generator")) {
    await expect(main.locator(`section a[href="${checkoutPath}${path}"]`)).toHaveCount(1);
  }
});
