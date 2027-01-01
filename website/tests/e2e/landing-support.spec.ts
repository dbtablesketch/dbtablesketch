// The ways to support the project with money, on two fixture builds: `with-release` has an address
// (scripts/build-fixture-sites.ts) and `without-release` has none, as the site until there is one.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { fixtureSupportAddress } from "../../scripts/fixtures/support-address";
import { basePath } from "../../playwright.config";

test(
  "WS-02.1 with an address the last section and the footer lead to it",
  { tag: "@with-release" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${basePath}/`);
    const openSource = page.locator("section#open-source");
    await expect(
      openSource.getByRole("heading", { level: 3, name: "Support the project" }),
    ).toBeVisible();
    await expect(openSource.locator("[data-support-block]")).toContainText(
      "Support pays for the domain, the tools and services behind the development, and the time that goes into it. Every feature stays free either way.",
    );
    await expect(openSource.getByRole("link", { name: "Support DBTableSketch" })).toHaveAttribute(
      "href",
      fixtureSupportAddress,
    );
    const footer = page.getByRole("navigation", { name: "Footer" });
    await expect(footer.getByRole("link", { name: "Support the project" })).toHaveAttribute(
      "href",
      fixtureSupportAddress,
    );

    const results = await new AxeBuilder({ page })
      .include("[data-support-block]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  },
);

test(
  "WS-02.1 without an address the page says nothing about support",
  { tag: "@without-release" },
  async ({ page }) => {
    await page.goto(`${basePath}/`);
    await expect(page.locator("section#open-source")).toBeVisible();
    await expect(page.locator("[data-support-block]")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText("Support the project");
    await expect(page.getByRole("link", { name: "Support DBTableSketch" })).toHaveCount(0);
  },
);
