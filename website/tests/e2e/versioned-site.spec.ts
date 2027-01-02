// The site once there is a stable release (WS-04): the release at the root, the beta at /next/.
// Runs on the fixture build `versioned-site` (scripts/build-versioned-fixture-site.ts), where only
// the beta has a template of the app and a page of the docs.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { siteOrigin } from "../../lib/site-address";
import { basePath } from "../../playwright.config";
import {
  betaOnlyDocsPage,
  betaOnlyTemplate,
  betaVersion,
  stableVersion,
} from "../../scripts/fixtures/versioned-site";
import {
  createDiagramInApp,
  deepLinkDiagramName,
  expectAppAtDeepLinkDiagram,
  expectPathname,
} from "./app-deep-links";
import { betaBasePath, siteVersions } from "./versioned-site-pages";

const banner = (page: Page) => page.getByRole("region", { name: "About this version" });
const stableLink = (page: Page) =>
  banner(page).getByRole("link", { name: "Go to the stable version" });

test("WS-04.1 no page of the stable site has the Beta banner", async ({ page }) => {
  for (const path of [
    "/",
    "/docs/",
    "/docs/editor/canvas/",
    "/changelog/",
    "/download/",
    "/api/",
  ]) {
    await page.goto(`${basePath}${path}`);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(banner(page)).toHaveCount(0);
  }
});

test("WS-04.1 every page of /next/ has one Beta banner that links the same stable page", async ({
  page,
}) => {
  for (const path of ["/", "/docs/", "/docs/editor/canvas/", "/changelog/", "/download/"]) {
    await page.goto(`${betaBasePath}${path}`);
    await expect(banner(page)).toHaveCount(1);
    await expect(banner(page)).toContainText("Beta");
    await expect(stableLink(page)).toHaveAttribute("href", `${basePath}${path}`);
  }
});

test("WS-04.1 the banner leads to the stable page and follows the reader through the docs", async ({
  page,
}) => {
  await page.goto(`${betaBasePath}/docs/`);
  // A link inside the site changes the page without loading it again.
  await page.locator("#nd-sidebar").getByRole("link", { name: "Getting started" }).click();
  await expectPathname(page, `${betaBasePath}/docs/getting-started/`);
  await expect(stableLink(page)).toHaveAttribute("href", `${basePath}/docs/getting-started/`);
  await stableLink(page).click();
  await expectPathname(page, `${basePath}/docs/getting-started/`);
  await expect(banner(page)).toHaveCount(0);
});

test("WS-04.1 /next/download/ shows the newest beta and /download/ the stable release", async ({
  page,
}) => {
  for (const { siteBasePath, version, channel } of siteVersions) {
    await page.goto(`${siteBasePath}/download/`);
    await expect(page.getByTestId("download-header").getByTestId("version")).toHaveText(version);
    // Each offers the other release beside its own.
    const releaseChoice = page.getByRole("group", { name: "Which release to run with Docker" });
    await expect(
      releaseChoice.getByRole("button", { name: `Stable ${stableVersion}` }),
    ).toHaveAttribute("aria-pressed", String(channel === "stable"));
    await expect(
      releaseChoice.getByRole("button", { name: `Beta ${betaVersion}` }),
    ).toHaveAttribute("aria-pressed", String(channel === "beta"));
  }
});

test("WS-04.1 the reference pages are at the root alone, and nothing in the beta links one", async ({
  request,
}) => {
  for (const path of ["/api/", "/mcp/"]) {
    expect((await request.get(`${basePath}${path}`)).status()).toBe(200);
    expect((await request.get(`${betaBasePath}${path}`)).status()).toBe(404);
  }
  for (const path of ["/", "/docs/", "/download/", "/llms.txt", "/agents.md"]) {
    const response = await request.get(`${betaBasePath}${path}`);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).not.toMatch(/\/next\/(api|mcp)\/["\\)<>]/);
  }
  // The search index of the beta's docs is beside the page it does not have.
  expect((await request.get(`${betaBasePath}/api/search`)).status()).toBe(200);
});

test("WS-04.1 the docs link a file as their own version has it", async ({ page }) => {
  for (const [siteBasePath, reference] of [
    [basePath, `v${stableVersion}`],
    [betaBasePath, "develop"],
  ]) {
    await page.goto(`${siteBasePath}/docs/`);
    await expect(
      page.locator("#nd-page").getByRole("link", { name: "Apache License 2.0" }),
    ).toHaveAttribute(
      "href",
      `https://github.com/dbtablesketch/dbtablesketch/blob/${reference}/LICENSE`,
    );
  }
});

test("WS-04.2 a docs page that only develop has is in /next/docs/ and not in /docs/", async ({
  page,
  request,
}) => {
  const pagePath = `/docs/editor/${betaOnlyDocsPage.name}/`;
  await page.goto(`${betaBasePath}${pagePath}`);
  await expect(page.getByRole("heading", { level: 1, name: betaOnlyDocsPage.title })).toBeVisible();
  // The stable site has no such page, so the banner leads to its first one.
  await expect(stableLink(page)).toHaveAttribute("href", `${basePath}/`);

  expect((await request.get(`${basePath}${pagePath}`)).status()).toBe(404);
  await page.goto(`${basePath}/docs/`);
  await expect(
    page.locator("#nd-sidebar").getByRole("link", { name: "Getting started" }),
  ).toBeVisible();
  await expect(page.locator(`a[href*="${betaOnlyDocsPage.name}"]`)).toHaveCount(0);
});

test("WS-04.2 a template that only develop has is in /next/app/ and not in /app/", async ({
  page,
}) => {
  const templates = page.getByRole("list", { name: "Templates" });
  await page.goto(`${betaBasePath}/app/`);
  await expect(templates.getByRole("button", { name: "Blog", exact: true })).toBeVisible();
  await expect(templates.getByRole("button", { name: betaOnlyTemplate.name })).toBeVisible();

  await page.goto(`${basePath}/app/`);
  await expect(templates.getByRole("button", { name: "Blog", exact: true })).toBeVisible();
  await expect(templates.getByRole("button", { name: betaOnlyTemplate.name })).toHaveCount(0);
});

for (const { siteBasePath, version, channel } of siteVersions) {
  test(`WS-04.2 About in the ${channel} app names its own version and channel`, async ({
    page,
  }) => {
    await createDiagramInApp(page, siteBasePath);
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
    const about = page.getByRole("dialog", { name: "About DBTableSketch" });
    await expect(about.getByTestId("about-version")).toHaveText(version);
    await expect(about.getByTestId("about-channel")).toHaveText(channel);
  });
}

test("WS-04.2 a diagram made in the beta's app stays out of the stable one", async ({ page }) => {
  await createDiagramInApp(page, betaBasePath);
  await page.goto(`${betaBasePath}/app/`);
  const diagramList = page.getByRole("list", { name: "Your diagrams" });
  await expect(diagramList.getByText(deepLinkDiagramName)).toBeVisible();

  await page.goto(`${basePath}/app/`);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();
});

for (const { siteBasePath, channel } of siteVersions) {
  test(`WS-04.4 WS-01.3 a deep link to a diagram of the ${channel} app opens it, also after a reload`, async ({
    page,
  }) => {
    const diagramId = await createDiagramInApp(page, siteBasePath);
    const deepLink = `${siteBasePath}/app/d/${diagramId}?view=code#table-users`;
    const expectDiagramAtDeepLink = async () => {
      await expectAppAtDeepLinkDiagram(page);
      const { pathname, search, hash } = new URL(page.url());
      expect(`${pathname}${search}${hash}`).toBe(deepLink);
    };
    const response = await page.goto(deepLink);
    // The root's 404.html answers for both apps and sends the path on.
    expect(response?.status()).toBe(404);
    await expectDiagramAtDeepLink();
    await page.reload();
    await expectDiagramAtDeepLink();
  });
}

test("WS-04.4 a docs page that only the beta has is in no list of the root", async ({
  request,
}) => {
  for (const fileName of ["sitemap.xml", "llms.txt", "llms-full.txt"]) {
    const listedText = await (await request.get(`${basePath}/${fileName}`)).text();
    expect(listedText, fileName).toContain("/docs/getting-started/");
    expect(listedText, fileName).not.toContain(betaOnlyDocsPage.name);
  }
  const betaText = await (await request.get(`${betaBasePath}/llms.txt`)).text();
  expect(betaText).toContain(
    `(${siteOrigin}${betaBasePath}/docs/editor/${betaOnlyDocsPage.name}/)`,
  );
});

for (const path of ["/", "/docs/"]) {
  test(`WS-04.1 the banner on /next${path} passes axe and leaves the header in view`, async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto(`${betaBasePath}${path}`);
      await expect(banner(page)).toBeVisible();
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    }

    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => window.scrollTo({ top: 600, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    const bannerBox = (await banner(page).boundingBox())!;
    expect(bannerBox.y).toBe(0);
    const headerId = path === "/" ? "#nd-nav" : "#nd-subnav";
    const headerBox = (await page.locator(headerId).boundingBox())!;
    expect(headerBox.y).toBeGreaterThanOrEqual(bannerBox.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
}
