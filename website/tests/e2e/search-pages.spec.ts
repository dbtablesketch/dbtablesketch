// The pages for what people search for (#1586), on the part of the site built from this checkout.
import AxeBuilder from "@axe-core/playwright";
import { expect } from "@playwright/test";

import { dialectNames } from "@dbtablesketch/core-protocol/link-rules";

import { searchPages } from "../../lib/search-pages/search-pages";
import { siteOrigin } from "../../lib/site-address";
import { expectPathname } from "./app-deep-links";
import { test } from "./checkout-site";

for (const searchPage of searchPages) {
  const { path, example } = searchPage;

  test.describe(path, () => {
    test("the example opens in the app as a diagram", async ({ checkoutPath, page }) => {
      await page.goto(`${checkoutPath}${path}`);
      await page.getByRole("link", { name: "Open the example" }).click();
      await expect(page).toHaveURL((url) => url.pathname.startsWith(`${checkoutPath}/app/d/`));
      if (example.importLog !== undefined) {
        const importLog = page.locator("[data-opened-link-log]");
        for (const message of example.importLog) {
          await expect(importLog).toContainText(message);
        }
        await importLog.locator("[data-slot=dialog-footer]").getByRole("button").click();
      }
      await expect(
        page.getByRole("button", {
          name: `Dialect: ${dialectNames[example.dialect]}. Change the dialect`,
        }),
      ).toBeVisible();
      await expect(page.getByTestId("status-bar")).toContainText(
        new RegExp(`(^|\\D)${example.tables.length} tables`),
      );
    });

    test("the other button opens the app where one's own schema goes in", async ({
      checkoutPath,
      page,
    }) => {
      await page.goto(`${checkoutPath}${path}`);
      await page.getByRole("link", { name: searchPage.ownStart.label }).click();
      await expectPathname(page, `${checkoutPath}/app/${searchPage.ownStart.appPage}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    });

    test("the page shows the example beside its diagram, the steps, the limits and the questions", async ({
      checkoutPath,
      page,
    }) => {
      await page.goto(`${checkoutPath}${path}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(searchPage.heading);
      await expect(page.locator("#example pre")).toContainText(example.text.split("\n")[0]!);
      const diagram = page.locator("[data-example-diagram]").getByRole("img");
      for (const { name } of example.tables) {
        await expect(diagram).toHaveAccessibleName(new RegExp(`\\b${name}\\b`));
      }
      await expect(page.locator("[data-import-log]")).toHaveCount(example.importLog?.length ?? 0);
      await expect(page.locator("#steps ol > li")).toHaveCount(3);
      await expect(page.locator("#limits ul > li")).toHaveCount(
        searchPage.limits.kept.length + searchPage.limits.leftOut.length,
      );
      await expect(page.locator("[data-question]")).toHaveCount(3);

      const text = await page.locator('script[type="application/ld+json"]').textContent();
      const data = JSON.parse(text ?? "") as {
        "@type": string;
        itemListElement: { name: string; item: string }[];
      };
      expect(data["@type"]).toBe("BreadcrumbList");
      expect(data.itemListElement.map(({ name }) => name)).toEqual([
        "DBTableSketch",
        searchPage.name,
      ]);
      expect(data.itemListElement[1]?.item).toBe(`${siteOrigin}${checkoutPath}${path}`);
    });

    test("the footer leads to the page", async ({ checkoutPath, page }) => {
      await page.goto(`${checkoutPath}/`);
      await page
        .getByRole("navigation", { name: "Footer" })
        .getByRole("link", { name: searchPage.name, exact: true })
        .click();
      await expectPathname(page, `${checkoutPath}${path}`);
    });

    test("the page fits a phone, with buttons large enough to tap", async ({
      checkoutPath,
      page,
    }) => {
      for (const width of [280, 320, 390, 768, 1024]) {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(`${checkoutPath}${path}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        // The box around the diagram cuts off what does not fit, so the board is measured itself.
        const diagram = page.locator("[data-example-diagram]");
        const diagramEdges = await diagram.evaluate((element) => {
          const frame = element.getBoundingClientRect();
          const board = element.querySelector("svg[viewBox='0 0 520 380']")!;
          const { left, right } = board.getBoundingClientRect();
          return { isInside: left >= frame.left && right <= frame.right };
        });
        expect(diagramEdges.isInside, `the diagram at ${width}`).toBe(true);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      const button = page.getByRole("link", { name: "Open the example" });
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    });

    test("WS-10.2 axe finds no accessibility violations in light and dark", async ({
      checkoutPath,
      page,
    }) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`${checkoutPath}${path}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        for (const question of await page.locator("[data-question] summary").all()) {
          await question.click();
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
  });
}
