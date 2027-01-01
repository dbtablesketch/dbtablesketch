// The finished designs to look at and open (#1586), on the part of the site built from this checkout.
import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";

import { dialectNames } from "@dbtablesketch/core-protocol/link-rules";

import {
  exampleDiagramOf,
  examplePages,
  examplePath,
  examplesOverview,
  pictureText,
} from "../../lib/examples/example-pages";
import { siteOrigin } from "../../lib/site-address";
import { expectPathname } from "./app-deep-links";
import { test } from "./checkout-site";

for (const examplePage of examplePages) {
  const { id, heading } = examplePage;
  const path = examplePath(id);
  const { name, dialect, tables, sql } = exampleDiagramOf(id);

  test.describe(path, () => {
    test("the design opens in the app with its name, its database and every table", async ({
      checkoutPath,
      page,
    }) => {
      await page.goto(`${checkoutPath}${path}`);
      await page.getByRole("link", { name: "Open in the app" }).click();
      await expect(page).toHaveURL((url) => url.pathname.startsWith(`${checkoutPath}/app/d/`));
      await expect(page.getByTestId("editor-title")).toHaveText(name);
      await expect(
        page.getByRole("button", { name: `Dialect: ${dialectNames[dialect]}. Change the dialect` }),
      ).toBeVisible();
      await expect(page.getByTestId("status-bar")).toContainText(
        new RegExp(`(^|\\D)${tables.length} tables`),
      );
    });

    test("the page has the picture, every table, three decisions and the SQL for both databases", async ({
      checkoutPath,
      page,
    }) => {
      await page.goto(`${checkoutPath}${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
      const picture = page.getByRole("img", { name: pictureText(examplePage) });
      await picture.scrollIntoViewIfNeeded();
      await expect
        .poll(() => picture.evaluate((image) => (image as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(1000);
      await expect(page.locator("[data-example-table]")).toHaveCount(tables.length);
      await expect(page.locator("#decisions ol > li")).toHaveCount(3);
      for (const sqlDialect of ["postgresql", "mysql"] as const) {
        const panel = page.locator(`[data-example-sql="${sqlDialect}"]`);
        await expect(panel).toHaveJSProperty("open", sqlDialect === dialect);
        expect((await panel.locator("pre").textContent())?.trim()).toBe(sql[sqlDialect].trim());
      }
    });

    test("the breadcrumb leads to all examples, and search engines read it too", async ({
      checkoutPath,
      page,
    }) => {
      await page.goto(`${checkoutPath}${path}`);
      const text = await page.locator('script[type="application/ld+json"]').textContent();
      const data = JSON.parse(text ?? "") as { itemListElement: { name: string; item: string }[] };
      expect(data.itemListElement.map((step) => step.name)).toEqual([
        "DBTableSketch",
        examplesOverview.name,
        name,
      ]);
      expect(data.itemListElement[2]?.item).toBe(`${siteOrigin}${checkoutPath}${path}`);
      await page
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("link", { name: examplesOverview.name })
        .click();
      await expectPathname(page, `${checkoutPath}${examplesOverview.path}`);
    });
  });
}

test("the footer leads to the examples, and each card to its page", async ({
  checkoutPath,
  page,
}) => {
  for (const { id, heading } of examplePages) {
    await page.goto(`${checkoutPath}/`);
    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: examplesOverview.name, exact: true })
      .click();
    await expectPathname(page, `${checkoutPath}${examplesOverview.path}`);
    await expect(page.locator("[data-example]")).toHaveCount(examplePages.length);
    await page.locator(`[data-example="${id}"]`).click();
    await expectPathname(page, `${checkoutPath}${examplePath(id)}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
});

const everyPath = [examplesOverview.path, ...examplePages.map(({ id }) => examplePath(id))];

for (const path of everyPath) {
  test(`${path} fits a phone`, async ({ checkoutPath, page }) => {
    for (const width of [280, 320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${checkoutPath}${path}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });

  test(`WS-10.2 axe finds no accessibility violations on ${path} in light and dark`, async ({
    checkoutPath,
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(`${checkoutPath}${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      for (const closedPanel of await page
        .locator("[data-example-sql]:not([open]) summary")
        .all()) {
        await closedPanel.click();
      }
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        results.violations,
        `${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`,
      ).toEqual([]);
    }
  });
}
