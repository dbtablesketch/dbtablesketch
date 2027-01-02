// Sponsors (D43): every link leads to /sponsor/, which is there with and without an address for the
// money. Two fixture builds: `with-release` has one (scripts/build-fixture-sites.ts), and
// `without-release` has none, as the site until there is one.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { fixtureSupportAddress } from "../../scripts/fixtures/support-address";
import { basePath } from "../../playwright.config";

/** Looks at the landing page's two links under the top menu, and goes to the sponsor page by one. */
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
  await expect(sponsorHeading(page)).toBeVisible();
}

const header = (page: Page) => page.locator("#nd-nav");
const sponsorHeading = (page: Page) =>
  page.getByRole("heading", { level: 1, name: "Help keep DBTableSketch going" });

test(
  "WS-02.1 the top menu leads to the sponsor page, and so does the folded one on a phone",
  { tag: "@without-release" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${basePath}/`);
      if (width === 360) {
        await header(page).getByRole("button", { name: "Toggle Menu" }).click();
      }
      await header(page).getByRole("link", { name: "Sponsor", exact: true }).click();
      await expect(sponsorHeading(page)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`${basePath}/sponsor/?$`));
    }
    // The docs have the same links in their sidebar.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${basePath}/docs/`);
    await expect(
      page.locator("#nd-sidebar").getByRole("link", { name: "Sponsor", exact: true }),
    ).toHaveAttribute("href", /\/sponsor\/?$/);
  },
);

test(
  "WS-02.1 the top menu fits on one line at every width that shows it",
  { tag: "@without-release" },
  async ({ page }) => {
    await page.goto(`${basePath}/`);
    for (const width of [640, 700, 767, 768, 900, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await expect(header(page).getByRole("link", { name: "Sponsor", exact: true })).toBeVisible();
      const parts = await header(page)
        .locator("nav")
        .evaluate((bar) =>
          // What stands in the bar side by side: the name, each link, and the controls.
          [...bar.querySelectorAll("a, button")]
            .map((part) => part.getBoundingClientRect())
            .filter(({ width }) => width > 0)
            .map(({ left, right, height }) => ({ left, right, height }))
            .sort((first, second) => first.left - second.left),
        );
      for (const [index, part] of parts.entries()) {
        expect(part.left, `part ${index} at ${width} px`).toBeGreaterThanOrEqual(
          (parts[index - 1]?.right ?? 0) - 1,
        );
        expect(part.height, `part ${index} at ${width} px`).toBeLessThanOrEqual(44);
      }
      expect(parts.at(-1)!.right, `the last part at ${width} px`).toBeLessThanOrEqual(width);
    }
  },
);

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
