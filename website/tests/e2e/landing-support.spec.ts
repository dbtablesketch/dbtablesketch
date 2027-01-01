// Sponsors (D43): every link leads to /sponsor/, which is there with and without an address for the
// money. Two fixture builds: `with-release` has one (scripts/build-fixture-sites.ts), and
// `without-release` has none, as the site until there is one.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { fixtureSupportAddress } from "../../scripts/fixtures/support-address";
import { basePath } from "../../playwright.config";

/** Goes to the sponsor page by both of the landing page's links, and ends there. */
async function openSponsorPageFromLandingPage(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${basePath}/`);
  const footer = page.getByRole("navigation", { name: "Footer" });
  await expect(footer.getByRole("link", { name: "Sponsor" })).toHaveAttribute(
    "href",
    /\/sponsor\/?$/,
  );
  const block = page.locator("section#open-source [data-support-block]");
  await expect(block.getByRole("heading", { level: 3, name: "Support the project" })).toBeVisible();
  await block.getByRole("link", { name: "Sponsor" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Help keep DBTableSketch going" }),
  ).toBeVisible();
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
}

test(
  "WS-02.1 with an address the sponsor page has a button to it",
  { tag: "@with-release" },
  async ({ page }) => {
    await openSponsorPageFromLandingPage(page);
    const sponsor = page.getByTestId("sponsor-now");
    await expect(sponsor.getByRole("link", { name: "Sponsor" })).toHaveAttribute(
      "href",
      fixtureSupportAddress,
    );
    await expect(sponsor).not.toContainText("not ready yet");
    await expectNoAxeViolations(page);
  },
);

test(
  "WS-02.1 without an address the sponsor page leads to the maintainer, and says how to help without money",
  { tag: "@without-release" },
  async ({ page }) => {
    await openSponsorPageFromLandingPage(page);
    const sponsor = page.getByTestId("sponsor-now");
    await expect(sponsor).toContainText("Our page there is not ready yet");
    await expect(sponsor.getByRole("link")).toHaveCount(1);
    await expect(sponsor.getByRole("link", { name: "Write on LinkedIn" })).toHaveAttribute(
      "href",
      "https://www.linkedin.com/in/shibbirweb/",
    );
    await expect(page.getByRole("heading", { name: "What sponsors get" })).toBeVisible();
    await expect(page.getByTestId("sponsors")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Help without money" })).toBeVisible();
    await expectNoAxeViolations(page);
  },
);
